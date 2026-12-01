const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const courseContract = require('./courseContract.cjs');
const test = require('node:test');
const ts = require('typescript');

// Exercise the same modules used by both clients without writing build files.
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(
  fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText, filename);
const { constructionTeachingPlan, constructionMistakeHint, isOrderedCompletion, awaitingConstructionRetry } = require('../src/constructionTeaching.ts');
const { lessonMistakeHint } = require('../src/lessonMistakeHints.ts');
const { sentenceHint } = require('../src/sentenceConstruction.ts');
const { lessonHelpText } = require('../src/lessonHelp.ts');
const { hasWrittenMistakeHelp } = require('../src/helpLanguage.ts');

test('additional registered courses explain every reachable construction swap', () => {
  const root = path.resolve(__dirname, '../..');
  const descriptors = JSON.parse(fs.readFileSync(path.join(root, 'backend/courses.json'), 'utf8'));
  for (const course of descriptors.slice(1)) {
    const lessons = JSON.parse(fs.readFileSync(path.join(root, course.catalogPath), 'utf8'));
    for (const lesson of lessons) for (const card of lesson.cards) {
      // A pair without a written module launches on the approved fallback hint (user decision 2026-11-28).
      if (!isOrderedCompletion(card) || !hasWrittenMistakeHelp(card)) continue;
      const context = `${lesson.id}/${card.slide_id}`;
      const plan = constructionTeachingPlan(card);
      assert.ok(plan.supported, `${context}: missing grammatical teaching plan`);
      for (let a = 0; a < plan.labels.length; a++) for (let b = a + 1; b < plan.labels.length; b++) {
        const result = constructionMistakeHint(card, swap(card, a, b));
        if (plan.labels[a] === plan.labels[b]) assert.equal(result, '', context);
        else {
          // German, Spanish, French and Portuguese course cards teach English speakers, so their frame is English.
          const frame = ['de', 'es', 'fr', 'pt'].includes(card.target_language) ? 'You put ' : 'Pusiste ';
          assert.ok(result.startsWith(frame), `${context}: missing specific correction`);
          assert.ok(result.length <= 230, `${context}: ${result.length} characters: ${result}`);
          assert.doesNotMatch(result, /undefined|“\s*”/, context);
        }
      }
    }
  }
});

test('German course cards explain German order and the one-or-two-people verb in English', () => {
  const { germanChoiceHint } = require('../src/germanTeaching.ts');
  const card = (target, prompt) => {
    const labels = target.match(/[a-zßà-öø-ÿ]+/gi);
    const options = labels.map((label, index) => ({ id: String(index), label, image_url: '' }));
    return { stage: 'Use', interaction_type: 'complete-sentence', target_language: 'de', prompt: prompt || target.replace(/[a-zßà-öø-ÿ]+/gi, '___'),
      options, correct_option_id: '0', correct_option_ids: options.map(option => option.id), answer_audio_text: target, audio_text: target };
  };
  const verbFirst = card('Er ist ein Junge.');
  assert.equal(constructionMistakeHint(verbFirst, swap(verbFirst, 0, 1)),
    'You put “ist” where “Er” goes. German puts the verb right after who does it: “Er ist”.');
  const article = card('Das Mädchen liest.');
  assert.equal(constructionMistakeHint(article, swap(article, 0, 1)),
    'You put “Mädchen” where “Das” goes. In “Das Mädchen” the article comes first, then the noun.');
  assert.equal(constructionTeachingPlan(card('Der Junge und das Mädchen schreiben. Sie schreiben.')).supported, true);
  // Words outside the supported German patterns never get an invented rule.
  assert.equal(constructionTeachingPlan(card('Der Hund läuft.')).supported, false);
  const choice = { stage: 'Listen', target_language: 'de', audio_text: 'Sie lesen.', spanish_translation: 'They are reading.',
    correct_option_id: 'lesen', options: [{ id: 'lesen', label: 'Sie lesen.' }, { id: 'liest', label: 'Sie liest.' }] };
  assert.equal(germanChoiceHint(choice, 'liest'),
    'You heard “Sie lesen”: They are reading. “liest” is for one person; “lesen” is for two.');
  assert.equal(lessonMistakeHint(choice, 'liest'), germanChoiceHint(choice, 'liest'));
});

test('Spanish course cards explain Spanish order, agreement, es/está and one-or-more in English', () => {
  const { spanishChoiceHint } = require('../src/spanishTeaching.ts');
  const card = (target) => {
    const labels = target.match(/[a-zà-öø-ÿ]+/gi);
    const options = labels.map((label, index) => ({ id: String(index), label, image_url: '' }));
    return { stage: 'Use', interaction_type: 'complete-sentence', target_language: 'es', prompt: target.replace(/[a-zà-öø-ÿ]+/gi, '___'),
      options, correct_option_id: '0', correct_option_ids: options.map(option => option.id), answer_audio_text: target, audio_text: target };
  };
  const pronounFirst = card('Él es un niño.');
  assert.equal(constructionMistakeHint(pronounFirst, swap(pronounFirst, 0, 1)),
    'You put “es” where “Él” goes. The verb comes right after who it is about: “Él es”.');
  for (const supported of ['El niño y la niña están escribiendo. Ellos están escribiendo.', 'Son una familia.', 'Son bebés.',
    'Los adultos están sentados.', 'El hombre está sentado.', 'Ellas son hermanas.']) {
    assert.equal(constructionTeachingPlan(card(supported)).supported, true, supported);
  }
  // Agreement errors and unknown words never get an invented rule.
  for (const unsupported of ['La niño está comiendo.', 'Ellos está comiendo.', 'El hombre está sentados.', 'El dragón está corriendo.']) {
    assert.equal(constructionTeachingPlan(card(unsupported)).supported, false, unsupported);
  }
  const choice = (correct, wrong, english) => ({ stage: 'Listen', target_language: 'es', audio_text: correct, spanish_translation: english,
    correct_option_id: 'right', options: [{ id: 'right', label: correct }, { id: 'wrong', label: wrong }] });
  const number = choice('Ellos están comiendo.', 'Ellos está comiendo.', 'They are eating.');
  assert.equal(spanishChoiceHint(number, 'wrong'),
    'You heard “Ellos están comiendo”: They are eating. “está” is for one person; “están” is for more than one.');
  const serEstar = choice('Él está comiendo.', 'Él es comiendo.', 'He is eating.');
  assert.equal(spanishChoiceHint(serEstar, 'wrong'),
    'You heard “Él está comiendo”: He is eating. “es” says who someone is; “está” says what someone is doing.');
  assert.equal(lessonMistakeHint(number, 'wrong'), spanishChoiceHint(number, 'wrong'));
  // Spanish 1.6-1.9: family nouns, -ando family actions, "no" before the verb, and who-questions.
  for (const supported of ['Ellos son los abuelos.', 'Los abuelos y los nietos', 'Los padres están hablando. Ellos están hablando.',
    'Un hermano está estudiando.', 'Ellos no están durmiendo. Ellos están hablando.', 'Ellos no están sentados.',
    '¿Quiénes son ellos?', '¿Quién es ella?']) {
    assert.equal(constructionTeachingPlan(card(supported)).supported, true, supported);
  }
  for (const unsupported of ['¿Quiénes es ellos?', '¿Quién es ellos?', 'La padre está cocinando.']) {
    assert.equal(constructionTeachingPlan(card(unsupported)).supported, false, unsupported);
  }
  const negation = card('Él no está cocinando.');
  assert.equal(constructionMistakeHint(negation, swap(negation, 1, 2)),
    'You put “está” where “no” goes. “no” comes before the verb: Spanish says “no está”, English says “is not”.');
  const question = card('¿Quiénes son ellos?');
  assert.equal(constructionMistakeHint(question, swap(question, 0, 2)),
    'You put “ellos” where “Quiénes” goes. “Quiénes” asks who about more than one person, so the question starts with it.');
  // Spanish 1.10-1.13: pets, friends and people; mascota and persona are always feminine.
  for (const supported of ['El perro es una mascota.', 'Son mascotas.', 'La persona está sentada.', 'Las personas están hablando.',
    'Las amigas y el conejo están sentados.', 'La hija y una amiga están jugando.', 'Él es el esposo.',
    '¿Quién es él? Él es el padre.', 'Ellos son los abuelos. Ellos no están durmiendo.']) {
    assert.equal(constructionTeachingPlan(card(supported)).supported, true, supported);
  }
  for (const unsupported of ['El perro es un mascota.', 'La persona está sentado.', 'Los amigas están jugando.']) {
    assert.equal(constructionTeachingPlan(card(unsupported)).supported, false, unsupported);
  }
  const mixed = card('Las amigas y el conejo están sentados.');
  assert.equal(constructionMistakeHint(mixed, swap(mixed, 5, 6)),
    'You put “sentados” where “están” goes. “están” + “sentados”: a group with a masculine noun takes the masculine plural “sentados”.');
  // Spanish Unit 2: things and places; colors and sizes agree with the noun and come after it.
  for (const supported of ['Es un autobús.', 'Es una mesa, no una silla.', 'Esta es una bolsa.', 'Estos son libros.',
    'Estas son sillas.', 'El carro es rojo.', 'La bicicleta es usada.', 'Las bolsas son blancas.', 'La silla es café.',
    'La casa es muy grande.', 'Tres libros verdes', 'Cuatro plumas amarillas', 'Es el número cinco.', 'Ella es estudiante.',
    'Es un salón de clases.', 'La mujer trabaja en la escuela.', 'El niño está corriendo en el parque.',
    '¿Qué es esto? Estos son carros.', '¿De qué color son? Los libros son verdes.']) {
    assert.equal(constructionTeachingPlan(card(supported)).supported, true, supported);
  }
  for (const unsupported of ['El carro es roja.', 'Las bolsas son blancos.', 'Este es una silla.', 'Estos son sillas.',
    'Tres libro verdes', 'Tres verdes libros', 'Es un mesa.', 'La mujer trabaja en el escuela.', 'Ella es un estudiante.']) {
    assert.equal(constructionTeachingPlan(card(unsupported)).supported, false, unsupported);
  }
  const color = card('Las bolsas son blancas.');
  assert.equal(constructionMistakeHint(color, swap(color, 2, 3)),
    'You put “blancas” where “son” goes. After “son” comes the color or size, matching “Las bolsas”: “blancas”.');
  // Spanish Unit 3: yo/tú/nosotros, tener, de + country, jobs and nationalities that agree, mi/tu/su/nuestro.
  for (const supported of ['Me llamo Ana.', '¿Cómo te llamas?', 'Yo soy Ana.', 'Tú eres Luis.', 'Nosotros estamos hablando.',
    'Estoy cocinando.', 'Tengo catorce años.', 'Ella tiene dieciséis años.', 'Soy de Estados Unidos.', 'La abuela es de España.',
    'Soy canadiense.', 'Ella es agricultora.', 'Él es mesero.', 'Este es mi libro.', 'Estos son nuestros libros.',
    'Esta es nuestra casa.', 'Su nombre es Sofía.', 'Ellos tienen su equipaje.', 'Tenemos libros.', 'Esto es Estados Unidos.',
    '¿Él está comiendo? No, no está comiendo.', '¿Estás leyendo?', '¿Ella es mecánica? No, no es mecánica.',
    '¿Qué están haciendo ellos?', '¿De dónde eres?', 'Es el número diecinueve.', 'Él no es el padre.']) {
    assert.equal(constructionTeachingPlan(card(supported)).supported, true, supported);
  }
  for (const unsupported of ['Yo es Ana.', 'Tú soy Luis.', 'Ella es agricultor.', 'Él es mesera.', 'Este es mi casa.',
    'Estos son nuestras libros.', 'Ella tiene dieciséis.', 'Yo tengo una libro.', 'Me llamo.', 'Soy de Francia.']) {
    assert.equal(constructionTeachingPlan(card(unsupported)).supported, false, unsupported);
  }
  const age = card('Tengo catorce años.');
  assert.equal(constructionMistakeHint(age, swap(age, 1, 2)),
    'You put “años” where “catorce” goes. Age uses tener: “Tengo catorce años”, not ser.');
  // Spanish Unit 4: location with estar, hay, reflexive mornings, present tense, days, time and months.
  for (const supported of ['El libro azul está al lado del teléfono.', 'La bolsa está debajo de la silla.', 'El gato está en las escaleras.',
    'Hay dos bolsas debajo de la mesa.', 'Hay una cama en la recámara.', 'Hay doce meses en un año.', 'Me cepillo los dientes en el baño.',
    'Primero, me despierto.', 'Por último, voy a la escuela.', 'Lavamos nuestra ropa.', 'Ellos vienen a mi casa.', 'Veo al gato sobre el sofá.',
    'Encuentro mi libro debajo del sofá.', 'Vengo a casa.', '¿Tú trabajas?', 'No, no estudio.', 'Sí, juego en el parque.',
    'Son las nueve de la noche.', 'Es la una.', 'Hoy es lunes.', 'Es marzo.', 'Mi cumpleaños es en diciembre.', 'Es el fin de semana.',
    '¿Dónde está el teléfono?', '¿Qué hora es?', 'Esta es la cocina.', 'La sala']) {
    assert.equal(constructionTeachingPlan(card(supported)).supported, true, supported);
  }
  for (const unsupported of ['El libro azul están al lado del teléfono.', 'La bolsa está debajo del silla.', 'Hay dos bolsa.',
    'Me despiertas.', 'Lavamos nuestro ropa.', 'Ellos viene a mi casa.', 'Son las una.', 'Este es la cocina.', 'Vengo a la casa casa.']) {
    assert.equal(constructionTeachingPlan(card(unsupported)).supported, false, unsupported);
  }
  // Spanish Unit 5: food, un poco de, gustar, prices, ¿Me da…?, Aquí está/están and usted questions.
  for (const supported of ['El niño está comiendo arroz.', 'Hay un poco de agua.', 'Me gustan las manzanas.', 'No me gusta la leche.',
    'Les gustan las uvas.', 'Me gustan el queso y la ensalada.', 'Como carne y verduras en la cena.', 'Ellos almuerzan a la una.',
    'El jugo cuesta cuatro dólares.', '¿Cuánto cuesta la bolsa?', '¿Cuántas manzanas hay?', 'El precio es de un dólar.',
    'Es el número cincuenta.', 'Es pan.', 'La pluma es barata.', '¿Me da café y huevos, por favor?', 'Aquí están sus tres manzanas.',
    'Aquí está su bolsa azul.', '¿Quiere una bolsa?', 'A mí tampoco.', 'Muchas gracias.', 'Agua, por favor.']) {
    assert.equal(constructionTeachingPlan(card(supported)).supported, true, supported);
  }
  for (const unsupported of ['Me gusta las manzanas.', 'Me gustan el café.', '¿Cuántos manzanas hay?', '¿Cuánto cuestan el jugo?',
    'Aquí está sus tres manzanas.', 'La pluma es barato.', 'Hay un poco de manzanas.', 'Ellos almuerzan a las una.']) {
    assert.equal(constructionTeachingPlan(card(unsupported)).supported, false, unsupported);
  }
  // Spanish Unit 6: places, ir en, subirse/bajarse, where places are, tú directions, poder and timetables.
  for (const supported of ['Voy a la plaza en taxi.', 'Ellos van en barco.', '¿Adónde va ella?', '¿Adónde vas?', 'Me bajo del autobús en la plaza.',
    'Luego, nos bajamos del barco.', 'Se suben al autobús.', 'La biblioteca está entre el banco y la farmacia.', 'El aeropuerto está lejos del hotel.',
    'La biblioteca está enfrente de la plaza.', 'El banco está a la izquierda.', 'Dobla a la izquierda en la esquina.', 'Para en el cine.',
    'Pasa el banco.', 'Sigue derecho.', 'No pueden ir en tren.', 'Puedes cruzar ahí.', 'Sí, puedo.', '¿Cómo llego al museo?',
    '¿Qué autobús va al museo?', '¿A qué hora sale el tren?', 'El tren llega a las diez.', 'La siguiente parada es el museo.',
    'Es una parada de autobús.', 'Manejo un carro.', 'Disculpa, por favor.', 'Lo siento, no.']) {
    assert.equal(constructionTeachingPlan(card(supported)).supported, true, supported);
  }
  for (const unsupported of ['¿Adónde va ellos?', 'Me bajo al autobús.', 'Nos subo al barco.', 'El banco está a la izquierdo.',
    'La biblioteca está entre el banco.', 'Voy en el tren azul rojo.', 'El tren llega a las una.']) {
    assert.equal(constructionTeachingPlan(card(unsupported)).supported, false, unsupported);
  }
  // Spanish Unit 7: the body, feelings, clothes, weather, gustar/querer/vamos a + activity, repair phrases, seasons, nature.
  for (const supported of ['Tengo diez dedos de los pies.', 'Esta es mi nariz.', '¿Cómo está el abuelo?', 'El abuelo está cansado.',
    'Estoy muy bien.', 'El bebé tiene hambre.', 'Tengo hambre y sed.', 'Mis calcetines son blancos.', 'Estos son mis pantalones azules.',
    '¿Qué tiempo hace hoy?', 'Hoy está nublado.', 'Hace frío y viento.', 'Hace frío y está nublado.', 'Hace calor en la tarde.',
    'El sábado hace sol.', 'Tengo los dedos de los pies fríos.', 'Tengo un suéter y una bufanda.', 'Me gusta andar en bicicleta.',
    '¿Te gusta jugar fútbol?', 'Sí, me gusta.', 'No, no me gusta.', '¿Quieres ver la tele?', 'Vamos a leer el sábado.',
    'Está bien.', 'No entiendo.', 'Habla despacio, por favor.', 'Necesito ayuda.', 'Es un buen día.', 'Ella tiene miedo.',
    'Es primavera.', 'La flor es amarilla.', 'El elefante está bebiendo.', 'Ellos juegan tenis.', 'Canto una canción.']) {
    assert.equal(constructionTeachingPlan(card(supported)).supported, true, supported);
  }
  for (const unsupported of ['El abuelo está cansada.', 'Ella está enojado.', 'Mi camisa es rojo.', 'Mis calcetines es blancos.',
    'Hace nublado.', 'Está sol.', 'Me gustan bailar.', 'Tengo la hambre.', 'Es un día buen.', 'Vamos a ver tele.', '¿Cómo están ella?']) {
    assert.equal(constructionTeachingPlan(card(unsupported)).supported, false, unsupported);
  }
  // Spanish A1+ Unit 1: looks, present-tense habits, how often, where family lives, pets, con + él/ella/ellos.
  for (const supported of ['Luis es alto.', 'Sofía es baja.', 'Ana tiene el pelo largo.', 'Diego tiene barba.', 'Es un hombre mayor.',
    'Es una mujer joven.', 'Ana lee libros.', 'Sofía y Luis nadan en la mañana.', 'Mi tía vive en Canadá.', 'Vivo en Estados Unidos.',
    'Esta es mi hermana mayor.', 'Luis tiene un hermano menor.', '¿Cuántos hermanos y hermanas tienes?', 'Mi abuela siempre toma té.',
    'Él a veces corre en el parque.', 'Siempre trabajo en casa.', '¿Con qué frecuencia estudias de noche?', 'La hija normalmente estudia de noche.',
    'Diego no cocina la cena.', 'No ceno en un restaurante.', '¿Tu abuela toma té?', '¿Dónde vive tu tía?', '¿Con quién vive tu primo?',
    '¿Cómo se llama?', 'Se llama Coco.', 'Ella cocina la cena con él.', 'Él juega fútbol con ellos.', 'Los niños leen con ella.']) {
    assert.equal(constructionTeachingPlan(card(supported)).supported, true, supported);
  }
  for (const unsupported of ['Luis es alta.', 'Sofía es bajo.', 'Mi tía viven en Canadá.', 'Ellos nada en la mañana.', 'Ella siempre tomo té.',
    'Esta es mi tío.', 'Sofía y Luis nada en el parque.', 'Mi abuela toma siempre té.', '¿Dónde viven tu tía?', 'Ana tiene el pelo larga.',
    'Se llama Pedro.', 'Es una hombre mayor.', 'Mi tíos vive en México.', 'Siempre está corriendo.']) {
    assert.equal(constructionTeachingPlan(card(unsupported)).supported, false, unsupported);
  }
  // Spanish A1+ Unit 2: ir a/al + place, ¿Cómo vas…?, “this one”, ordinals and floors, favorite colors, -es plurals,
  // “the red ones”, más … que / mayor que, “don’t” commands, siéntate, and claro/oscuro colors.
  for (const supported of ['Luis va al gimnasio.', '¿Adónde va Luis?', '¿Cómo va Diego a la oficina?', '¿Cómo vas al gimnasio?',
    'Ana va a la alberca en bicicleta.', '¿Tienes audífonos?', 'No es un teléfono. Es una cartera.', 'Esta es roja, pero esa no.', 'Esa es azul.',
    'El gimnasio está en el segundo piso.', 'Es el tercer piso.', 'Vivo en el sexto piso.', '¿Dónde vive Luis?', 'Mi color favorito es el morado.',
    '¿Cuál es tu color favorito?', 'El color favorito de ella es el morado.', 'Son autobuses.', 'Ellas son mujeres.', 'Tres relojes están en la mesa.',
    'Quiero los rojos.', 'Ella quiere las verdes.', '¿Cuáles quieres?', 'Quiero el azul.', 'Luis es más alto que Sofía.',
    'El carro es más pequeño que el autobús.', 'Soy menor que mi hermano.', 'El abuelo es mayor que el niño.', 'No comas en el salón.',
    'No uses tu teléfono.', 'Siéntate, por favor.', 'Mi bolsa es azul claro.', 'Ana tiene una bolsa azul oscuro.', 'El perro es café oscuro.',
    'Mi color favorito es el verde oscuro.', 'Las mujeres tienen relojes.']) {
    assert.equal(constructionTeachingPlan(card(supported)).supported, true, supported);
  }
  for (const unsupported of ['Quiero los roja.', 'El gimnasio está en el segunda piso.', 'Es el tercero piso.', 'Luis es más alto de Sofía.',
    'Luis es más alta que Sofía.', 'Soy más mayor que mi hermano.', 'Este es roja.', 'Mi camisa es roja oscuro.', 'Mi bolsa es azul clara.',
    'Mi color favorito es la morada.', 'Dos autobús están en la parada.', '¿Cómo vas Luis al gimnasio?', 'Las mujeres tiene relojes.']) {
    assert.equal(constructionTeachingPlan(card(unsupported)).supported, false, unsupported);
  }
  const notDoing = choice('Ella no está leyendo.', 'Ella está leyendo.', 'She is not reading.');
  assert.equal(spanishChoiceHint(notDoing, 'wrong'),
    'You heard “Ella no está leyendo”: She is not reading. “no” before the verb means “not”.');
});

test('Portuguese course cards explain Brazilian Portuguese order, agreement, é/está and one-or-more in English', () => {
  const { portugueseChoiceHint } = require('../src/portugueseTeaching.ts');
  const card = (target) => {
    const labels = target.match(/[a-zà-öø-ÿ]+/gi);
    const options = labels.map((label, index) => ({ id: String(index), label, image_url: '' }));
    return { stage: 'Use', interaction_type: 'complete-sentence', target_language: 'pt', prompt: target.replace(/[a-zà-öø-ÿ]+/gi, '___'),
      options, correct_option_id: '0', correct_option_ids: options.map(option => option.id), answer_audio_text: target, audio_text: target };
  };
  const pronounFirst = card('Ele é um menino.');
  assert.equal(constructionMistakeHint(pronounFirst, swap(pronounFirst, 0, 1)),
    'You put “é” where “Ele” goes. The verb comes right after who it is about: “Ele é”.');
  const contraction = card('O menino está correndo no parque.');
  assert.equal(constructionMistakeHint(contraction, swap(contraction, 4, 5)),
    'You put “parque” where “no” goes. “no” is “em” + “o” in one word, before “parque”.');
  const negation = card('Ele não está cozinhando.');
  assert.equal(constructionMistakeHint(negation, swap(negation, 1, 2)),
    'You put “está” where “não” goes. “não” comes before the verb: Portuguese says “não está”, English says “is not”.');
  for (const supported of ['As amigas e o coelho estão sentados.', 'Estes são nossos livros.', 'Tenho duas mãos.', 'Sou do México.',
    'Eu gosto de jogar futebol.', 'O bebê está com fome.', 'Faz frio e vento.', 'Tem uma cama no quarto.']) {
    assert.equal(constructionTeachingPlan(card(supported)).supported, true, supported);
  }
  // Agreement errors and unknown words never get an invented rule.
  for (const unsupported of ['A menino está comendo.', 'Eles está comendo.', 'O homem está sentados.', 'O dragão está correndo.',
    'Duas carros azuis', 'Este é minha casa.', 'O carro é vermelha.', 'Ela é cozinheiro.', 'Eu gosto café.', 'Sou da México.', 'Quem é eles?']) {
    assert.equal(constructionTeachingPlan(card(unsupported)).supported, false, unsupported);
  }
  const choice = (correct, wrong, english) => ({ stage: 'Listen', target_language: 'pt', audio_text: correct, spanish_translation: english,
    correct_option_id: 'right', options: [{ id: 'right', label: correct }, { id: 'wrong', label: wrong }] });
  const number = choice('Eles estão comendo.', 'Eles está comendo.', 'They are eating.');
  assert.equal(portugueseChoiceHint(number, 'wrong'),
    'You heard “Eles estão comendo”: They are eating. “está” is for one person or thing; “estão” is for more than one.');
  assert.equal(portugueseChoiceHint(choice('Ele está comendo.', 'Ele é comendo.', 'He is eating.'), 'wrong'),
    'You heard “Ele está comendo”: He is eating. “é” says who or what someone is; “está” says how someone is or what someone is doing.');
  assert.equal(lessonMistakeHint(number, 'wrong', 'en'), portugueseChoiceHint(number, 'wrong'));
});

function construction(target) {
  const labels = target.match(/[a-z]+(?:'[a-z]+)?/gi);
  const options = labels.map((label, index) => ({ id: String(index), label, image_url: '' }));
  return { stage: 'Use', interaction_type: 'complete-sentence', prompt: target.replace(/[a-z]+(?:'[a-z]+)?/gi, '___'),
    options, correct_option_id: '0', correct_option_ids: options.map(option => option.id), answer_audio_text: target, audio_text: target };
}
function swap(card, a, b) {
  const attempt = [...card.correct_option_ids];
  [attempt[a], attempt[b]] = [attempt[b], attempt[a]];
  return attempt;
}
function hint(target, a, b) {
  const card = construction(target);
  return constructionMistakeHint(card, swap(card, a, b));
}

test('destination questions, phrasal travel verbs and schedules explain their actual grammar', () => {
  const targets = [
    'I am going to the mall.', 'She is going to the museum.', 'We are going by boat.',
    'Finally, I am at the mall.', 'First, we are going to the airport.', 'After that, we are at the hotel.',
    'Where are you going?', 'Where is she going?', 'Where are they going?',
    'I get on the bus.', 'Then, I get off the train.', 'I get in the taxi.', 'Finally, I get out of the taxi.',
    'Go past the bank.', 'Turn left at the corner.', 'Then, turn right.', 'Finally, stop at the museum.',
    'The library is across from the bank.', 'The museum is between the bank and the library.',
    'You can cross the street here.', 'You cannot cross the street there.', 'Yes, I can.',
    'How do I get to the mall?', 'Which bus goes to the museum?',
    'I take the blue bus.', 'The next stop is the airport.', 'Here is your ticket.',
    'What time does the train leave?', 'What time does the bus arrive?',
    'I am going to the post office.', 'It is a movie theater.', 'It is a bus stop.',
  ];
  for (const target of targets) {
    const card = construction(target);
    assert.ok(constructionTeachingPlan(card).supported, target);
    for (let a = 0; a < card.options.length; a++) for (let b = a + 1; b < card.options.length; b++) {
      if (card.options[a].label.toLowerCase() === card.options[b].label.toLowerCase()) continue;
      const explanation = constructionMistakeHint(card, swap(card, a, b));
      assert.ok(explanation.length > 20 && explanation.length <= 230, `${target}: ${explanation}`);
      assert.doesNotMatch(explanation, /undefined|unsupported/);
    }
  }
  assert.match(hint('I am going to the mall.', 1, 2), /auxiliar.+antes del verbo.+going/);
  assert.doesNotMatch(hint('I am going to the mall.', 1, 2), /describ|futuro/);
  assert.match(hint('Where are you going?', 1, 2), /auxiliar.+antes de la persona/);
  assert.match(hint('I get off the bus.', 1, 2), /get off.+bajar.+después/);
  assert.match(hint('I get out of the taxi.', 2, 3), /get out of.+salir/);
  assert.doesNotMatch(hint('I get on the bus.', 1, 2), /encima|superficie/);
  assert.match(hint('What time does the train leave?', 2, 4), /does.+antes de.+train/);
  assert.match(hint('What time does the train leave?', 4, 5), /train.+antes de.+leave/);
  assert.match(hint('I am going to the post office.', 5, 6), /post office.+oficina de correos/);
  assert.equal(constructionTeachingPlan(construction('I am going to eat.')).supported, false,
    'Current destination support must not silently introduce the future going-to-plus-verb pattern.');
});

test('he/she routine forms keep the phrasal meaning of their base verb', () => {
  for (const target of ['Luis wakes up at seven.', 'He gets dressed.', 'She eats breakfast.', 'Ana brushes her teeth.']) {
    assert.ok(constructionTeachingPlan(construction(target)).supported, target);
  }
  assert.match(hint('Luis wakes up at seven.', 1, 2), /“wakes up” expresa despertarse/);
  assert.match(hint('He gets dressed.', 1, 2), /“gets dressed” expresa vestirse/);
  assert.match(hint('I wake up at six.', 1, 2), /“wake up” expresa despertarse/);
});

test('extended-family sentences explain where and who with someone lives', () => {
  for (const target of ['This is my aunt.', 'My uncle lives in Mexico.', 'Ana lives in the United States.', 'My cousin lives with my grandparents.']) {
    assert.ok(constructionTeachingPlan(construction(target)).supported, target);
  }
  assert.match(hint('My cousin lives with my grandparents.', 3, 4), /“with” va antes de “my grandparents”: introduce con quién/);
  assert.match(hint('My aunt lives in Canada.', 3, 4), /“in” va antes de “Canada”: introduce el lugar/);
  assert.match(hint('This is my uncle.', 2, 3), /“my” indica de quién es y va antes del nombre “uncle”/);
});

test('descriptions of people explain where the description goes', () => {
  for (const target of ['Luis is tall.', 'Sofia is short.', 'Ana has long hair.', 'Diego has a beard.',
    'He is an old man.', 'He is a young man.', 'She is an old woman.', 'She is a young woman.']) {
    assert.ok(constructionTeachingPlan(construction(target)).supported, target);
  }
  assert.match(hint('Ana has long hair.', 2, 3), /“long” describe “hair” y va antes del nombre/);
  assert.match(hint('He is an old man.', 3, 4), /“old” describe “man” y va antes del nombre/);
  assert.match(hint('Luis is tall.', 1, 2), /describe al sujeto/);
});

test('a word that is both a noun and a verb is the noun after an article and the verb after its subject', () => {
  for (const target of ['Luis drinks coffee.', 'He drinks coffee.', 'She reads books.', 'Sofia writes books.',
    'Diego eats fruit.', 'The drinks are on the table.']) {
    assert.ok(constructionTeachingPlan(construction(target)).supported, target);
  }
  assert.match(hint('He drinks coffee.', 0, 1), /“He” indica quién realiza la acción y va antes de “drinks”/);
  assert.match(hint('The drinks are on the table.', 1, 2), /primero “The drinks”, de quién hablamos, y después “are”/);
});

test('How many ... do you have? is a question, and older/younger describe the noun after them', () => {
  for (const target of ['How many brothers and sisters do you have?', 'How many brothers does Luis have?',
    'This is my older sister.', 'Ana has an older sister.', 'Luis has a younger brother.']) {
    assert.ok(constructionTeachingPlan(construction(target)).supported, target);
  }
  assert.equal(constructionTeachingPlan(construction('How many brothers do Luis have?')).supported, false,
    'The auxiliary must agree with the person.');
  const question = constructionTeachingPlan(construction('How many brothers and sisters do you have?'));
  assert.doesNotMatch(question.relations.map(relation => relation.explanation).join(' '), /afirmación/);
  assert.match(hint('How many brothers and sisters do you have?', 5, 6), /el auxiliar “do” va antes de “you”/);
  assert.match(hint('Ana has an older sister.', 3, 4), /“older” describe “sister” y va antes del nombre/);
});

test('A1+ 1.9-1.12: does-questions about a family member, its, and him/her/them after with', () => {
  for (const target of ['Does your grandmother drink tea?', 'Where does your aunt live?', 'Who does your cousin live with?',
    'Does your uncle live in Mexico?', 'Does the father work at home?', 'Yes, she does.', "No, he doesn't.",
    'The dog plays with its ball.', 'Its name is Coco.', 'I have a bird. Its name is Rio.', 'She cooks dinner with him.',
    'She reads with them.', 'They read with her.', 'The father plays football with him.']) {
    assert.ok(constructionTeachingPlan(construction(target)).supported, target);
  }
  assert.equal(constructionTeachingPlan(construction('Does your parents drink tea?')).supported, false,
    'Does agrees with one person; plural parents take do.');
  assert.equal(constructionTeachingPlan(construction('Who does your cousin live?')).supported, false,
    'Who does ... with? keeps its closing with.');
  assert.match(hint('Does your grandmother drink tea?', 0, 1), /auxiliar “Does”/);
  assert.match(hint('Does your grandmother drink tea?', 1, 2), /“your” indica de quién es y va antes del nombre “grandmother”/);
  assert.match(hint('Who does your cousin live with?', 4, 5), /“with” al final|“With” cierra la pregunta/);
  assert.match(hint('The dog plays with its ball.', 4, 5), /“its” indica de quién es y va antes del nombre “ball”/);
  assert.match(hint('She reads with them.', 2, 3), /“with” va antes de “them”: introduce con quién/);
  // "What time does the bus leave?" keeps its own schedule frame.
  const schedule = constructionTeachingPlan(construction('What time does the bus leave?'));
  assert.match(schedule.relations.map(relation => relation.explanation).join(' '), /el transporte/);
});

test('A1+ 1.11: a final him, her or them is the object pronoun in the choice hint', () => {
  const { relationalChoiceHint } = require('../src/choiceTeaching.ts');
  const card = { stage: 'Listen', audio_text: 'She reads with them.' };
  const option = label => ({ id: label, label, image_url: '' });
  assert.equal(relationalChoiceHint(card, option('She reads with them.'), option('She reads with her.')),
    '“with her” significa con ella; la frase escuchada dice “with them” (con ellos o con ellas).');
  assert.equal(relationalChoiceHint({ ...card, stage: 'Recognize' }, option('He cooks dinner with her.'), option('He cooks dinner with him.')),
    '“with him” significa con él; la imagen pide “with her” (con ella).');
  // A possessive her is followed by its noun, so it never takes the object reading.
  assert.equal(relationalChoiceHint(card, option('She plays with her friend.'), option('She plays with him.')), '');
});

test('polite requests, coordinated handovers and negative needs explain word order', () => {
  for (const target of ['Can I have coffee and eggs, please?', 'Here are your coffee and eggs.', 'Here are your three apples.', 'I do not want milk.', 'I do not need juice.']) {
    const card = construction(target);
    assert.equal(constructionTeachingPlan(card).supported, true, target);
    for (let a = 0; a < card.options.length; a++) for (let b = a + 1; b < card.options.length; b++) {
      const explanation = constructionMistakeHint(card, swap(card, a, b));
      assert.ok(explanation.length > 20 && explanation.length <= 230, `${target}: ${explanation}`);
      assert.doesNotMatch(explanation, /undefined|unsupported/);
    }
  }
  assert.match(hint('I do not want milk.', 2, 3), /“Not”.+después de “do”.+antes de “want”/);
  assert.match(hint('I do not need juice.', 2, 3), /“Not”.+después de “do”.+antes de “need”/);
  assert.match(hint('Can I have coffee and eggs, please?', 4, 5), /“and” une/);
});

test('agreement and physical money contrasts explain the actual mistake', () => {
  for (const [right, wrong, meaning] of [['Me too.', 'Me neither.', /yo también/], ['Me neither.', 'Me too.', /yo tampoco/], ['A dollar', 'Dollars', /un solo dólar/], ['Dollars', 'A dollar', /varios dólares/]]) {
    const card = {stage: 'Recognize', prompt: '', audio_text: '', correct_option_id: 'right',
      options: [{id:'right', label:right}, {id:'wrong', label:wrong}]};
    const result = lessonMistakeHint(card, 'wrong');
    assert.match(result, meaning);
    assert.ok(result.length <= 140, result);
    assert.doesNotMatch(result, /^La respuesta es|^Aquí corresponde/);
  }
});

function reviewSingleBlankCompletion(card, context) {
  assert.equal(card.interaction_type, 'complete', context);
  assert.equal(card.correct_option_ids?.length || 0, 0, context);
  assert.equal((card.prompt.match(/_{2,}|\[blank\]|\{blank\}/gi) || []).length, 1, context);
  assert.ok(card.options.length >= 2, context);
  const correct = card.options.find(option => option.id === card.correct_option_id);
  assert.ok(correct, context);
  assert.ok(card.options.every(option => /^[a-z]+(?:'[a-z]+)?$/i.test(option.label || '')), context);
  assert.equal(new Set(card.options.map(option => option.label.toLowerCase())).size, card.options.length, context);
  const completed = card.prompt.replace(/_{2,}|\[blank\]|\{blank\}/gi, correct.label);
  assert.equal(completed, card.answer_audio_text, context);
  const mistakes = card.options.filter(option => option.id !== correct.id);
  for (const option of mistakes) {
    const explanation = lessonMistakeHint(card, [option.id]);
    assert.ok(explanation.includes(option.label), `${context}: explain the selected word ${option.label}`);
    assert.ok(explanation.includes(correct.label), `${context}: explain why ${correct.label} fits`);
    assert.doesNotMatch(explanation, /Escucha otra vez\. La palabra|undefined|_{2,}|\[(?:blank|pausa)\]/, context);
    assert.ok(explanation.length <= 140, `${context}: ${explanation.length} characters`);
  }
  return mistakes.length;
}

test('a.m. and p.m. keep their internal dots in one tile and teach number before period', () => {
  for (const period of ['a.m.', 'p.m.']) {
    const target = `It is three ${period}`;
    const labels = ['It', 'is', 'three', period];
    const card = { stage: 'Use', interaction_type: 'complete-sentence', prompt: '___ ___ ___ ___',
      options: labels.map((label, index) => ({ id: String(index), label, image_url: '' })),
      correct_option_id: '0', correct_option_ids: ['0', '1', '2', '3'], audio_text: target, answer_audio_text: target };
    const plan = constructionTeachingPlan(card);
    assert.equal(plan.supported, true);
    assert.equal(plan.explanations.length, 4);
    const result = constructionMistakeHint(card, swap(card, 2, 3));
    assert.match(result, /primero va el número/);
    assert.match(result, /antes del mediodía/);
    assert.ok(result.length <= 230, result);
    const choice = { stage: 'Recognize', prompt: 'What time is it?', correct_option_id: 'right',
      options: [{ id: 'right', label: target }, { id: 'wrong', label: `It is three ${period === 'a.m.' ? 'p.m.' : 'a.m.'}` }] };
    assert.match(lessonMistakeHint(choice, ['wrong']), /mediodía/);
    assert.ok(lessonMistakeHint(choice, ['wrong']).length <= 140);
  }
});

// Reviewed grammar oracle, deliberately independent of the resolver's role tables.
const progressiveVerbs = ['eating', 'drinking', 'reading', 'writing', 'running', 'walking', 'swimming', 'sitting', 'sleeping', 'playing', 'studying', 'working', 'cooking', 'talking', 'watching', 'listening'];

test('possession sentences explain ours with its Spanish meaning and position', () => {
  for (const target of ['That house is ours.', 'This car is ours.', 'These books are ours.']) {
    const card = construction(target);
    assert.equal(constructionTeachingPlan(card).supported, true, target);
    const result = constructionMistakeHint(card, swap(card, 2, 3));
    assert.match(result, /“ours” significa “nuestro”/);
    assert.match(result, /va después de/);
    assert.doesNotMatch(result, /tuyo|undefined/);
  }
});

test('current-action questions teach the auxiliary, person and doing in every swapped position', () => {
  for (const target of ['What are you doing?', 'What is she doing?', 'What is he doing?', 'What are they doing?']) {
    assert.ok(constructionTeachingPlan(construction(target)).supported, target);
    for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
      const explanation = hint(target, a, b);
      assert.ok(explanation && explanation.length <= 230, `${target}/${a}/${b}: ${explanation}`);
    }
    assert.match(hint(target, 1, 2), /auxiliar va antes/);
    assert.match(hint(target, 2, 3), /va antes de “doing”/);
  }
  assert.equal(constructionTeachingPlan(construction('What are she doing?')).supported, false);
});

test('She sleeping is teaches auxiliary + main verb, not a subject description', () => {
  const result = hint('She is sleeping.', 1, 2);
  assert.equal(result, 'Pusiste “sleeping” donde va “is”. “is” es el auxiliar y va antes del verbo “sleeping”: “is sleeping”.');
  assert.match(hint('She is sleeping.', 0, 1), /el sujeto “She” va antes de “is”, el auxiliar del verbo “sleeping”/);
  assert.doesNotMatch(hint('She is sleeping.', 0, 2), /descrip|describe/);
  const partial = { ...construction('She is sleeping.'), interaction_type: 'complete2', prompt: 'She ___ ___.',
    correct_option_ids: ['1', '2'], options: construction('She is sleeping.').options.slice(1) };
  assert.equal(lessonMistakeHint(partial, ['2', '1']), result);
});

test('every reviewed progressive action keeps auxiliary, subject and negation roles distinct', () => {
  for (const action of progressiveVerbs) for (const [subject, auxiliary] of [['I', 'am'], ['She', 'is'], ['They', 'are']]) {
    const affirmative = `${subject} ${auxiliary} ${action}.`;
    const verbHint = hint(affirmative, 1, 2);
    assert.ok(verbHint.includes(`“${auxiliary}” es el auxiliar y va antes del verbo “${action}”`), verbHint);
    assert.doesNotMatch(verbHint, /descrip|describe|qué es el sujeto/);
    const subjectHint = hint(affirmative, 0, 1);
    assert.ok(subjectHint.includes(`el sujeto “${subject}” va antes de “${auxiliary}”, el auxiliar`), subjectHint);
    const negative = `${subject} ${auxiliary} not ${action}.`;
    for (const pair of [[1, 3], [2, 3], [1, 2]]) {
      const result = hint(negative, ...pair);
      assert.ok(result.includes(`“${auxiliary}” es el auxiliar; “not” va antes del verbo “${action}”`), result);
      assert.doesNotMatch(result, /descrip|describe/);
    }
  }
});

test('copular descriptions and non-progressive -ing uses do not become auxiliaries', () => {
  for (const [target, a, b] of [['She is tired.', 1, 2], ['She is a girl.', 1, 2],
    ['The book is on the table.', 2, 3], ['It is a living room.', 1, 2], ['I like listening to music.', 1, 2]]) {
    const result = hint(target, a, b);
    assert.ok(result, target);
    assert.doesNotMatch(result, /auxiliar|verbo en -ing/, `${target}: ${result}`);
  }
});

test('numbers after is: It is two, It is number eight and What number is it', () => {
  // Lessons 2.6-2.7 (2026-09-24) name numeral cards; every swap gets a real rule, never a blank.
  assert.ok(constructionTeachingPlan(construction('It is two.')).supported);
  assert.ok(constructionTeachingPlan(construction('It is number eight.')).supported);
  assert.ok(constructionTeachingPlan(construction('What number is it?')).supported);
  assert.equal(hint('It is number eight.', 2, 3),
    'Pusiste “eight” donde va “number”. Para decir qué número es, después de “is” va “number” y luego el número: “number eight”.');
  assert.match(hint('What number is it?', 0, 1), /“What number” pregunta qué número es/);
  assert.match(hint('What number is it?', 2, 3), /El verbo va antes de quien preguntamos/);
  for (const [a, b] of [[0, 1], [1, 2], [0, 3], [1, 3]]) assert.ok(hint('It is number eight.', a, b));
});

test('these and those are subjects, and a color can stand before "one"', () => {
  // Lesson 2.10 (2026-09-24): plural demonstratives and "Which one? The red one."
  for (const target of ['These are books.', 'Those are phones.', 'The red one.']) {
    assert.ok(constructionTeachingPlan(construction(target)).supported, target);
  }
  assert.match(hint('The red one.', 1, 2), /reemplaza al nombre/);
  const choice = (answer, wrong) => ({ stage: 'Recognize', interaction_type: 'i2t2', prompt: '',
    prompt_image_url: 'x.webp', correct_option_id: 'a', options: [{ id: 'a', label: answer }, { id: 'b', label: wrong }] });
  assert.equal(lessonMistakeHint(choice('Those are books.', 'These are books.'), 'b'),
    '“these” señala varias cosas cerca; aquí están lejos, por eso usamos “those”.');
  assert.equal(lessonMistakeHint(choice('These are books.', 'This is a book.'), 'b'),
    '“this” es para una sola cosa; aquí hay varias cosas, por eso usamos “these”.');
  assert.match(lessonMistakeHint(choice('This is a book.', 'That is a book.'), 'b'), /señala algo lejano/);
});

test('the screenshot teaches article placement, with both words present', () => {
  const card = { ...construction('He is a boy.'), interaction_type: 'complete2', prompt: 'He is ___ ___.',
    correct_option_ids: ['2', '3'], options: construction('He is a boy.').options.slice(2) };
  const result = lessonMistakeHint(card, ['3', '2']);
  assert.match(result, /Pusiste “boy” donde va “a”.+“a boy”.+“a”.+“boy”.+delante/);
  assert.doesNotMatch(result, /vocal|consonante|“an”|“\s*”/);
  assert.equal(result, sentenceHint(card, ['3', '2']));
});

test('the explanation changes with the mistaken relationship, not merely the target sentence', () => {
  assert.match(hint('I like apples.', 0, 1), /“I”.+quién realiza.+antes de “like”/);
  assert.match(hint('I like apples.', 1, 2), /Después de “like”.+lo que nos gusta.+“apples”/);
  assert.match(hint('He is a boy.', 0, 1), /afirmación.+“He”.+“is”.+descripción/);
  assert.match(hint('He is a boy.', 1, 2), /Después de “is”.+“a boy”.+describe/);
  assert.match(hint('Two blue cars.', 1, 2), /cantidad.+color.+nombre/);
  assert.match(hint('What is your name?', 0, 1), /pregunta.+“What”.+“is”.+verbo va antes/);
  assert.match(hint('How old are you?', 0, 1), /“How old”.+edad.+“How”.+antes/);
  assert.match(hint('I do not like milk.', 2, 3), /“Not”.+después de “do”.+antes de “like”/);
  assert.match(hint('The bus leaves at eight.', 3, 4), /“at”.+antes de “eight”.+cuándo/);
  assert.match(hint('I like listening to music.', 3, 4), /“to”.+“music”.+lo que escuchamos/);
  assert.match(hint('Do you want to read?', 3, 4), /“To”.+“want”.+antes del siguiente verbo/);
  assert.match(hint('Thank you.', 0, 1), /gracias.+“thank”.+antes de “you”/);
});

test('correct prefixes, identical occurrences, partial attempts and the second sentence retain context', () => {
  const card = construction('A woman. She is a woman.');
  const duplicateSwap = swap(card, 1, 5);
  assert.equal(sentenceHint(card, duplicateSwap), '');
  assert.equal(sentenceHint(card, ['0']), '');
  assert.equal(sentenceHint(card, ['0', '', '2', '3', '4', '5']), '');
  assert.match(sentenceHint(card, swap(card, 2, 3)), /Pusiste “is” donde va “She”.+“She”.+“is”/);
  const multiple = swap(card, 0, 1); [multiple[2], multiple[3]] = [multiple[3], multiple[2]];
  assert.match(sentenceHint(card, multiple), /^Pusiste “woman” donde va “A”/);
});

test('unsupported generated patterns fail the authoring contract instead of inventing a rule', () => {
  const card = construction('If I had known, I would have called.');
  assert.equal(constructionTeachingPlan(card).supported, false);
  assert.equal(sentenceHint(card, swap(card, 0, 1)), '');
  const mismatch = { ...construction('He is a boy.'), answer_audio_text: 'She is a girl.' };
  assert.equal(constructionTeachingPlan(mismatch).supported, false);
});

test('before-answer help names partial versus full construction and the actual controls', () => {
  const full = construction('He is a boy.');
  const partial = { ...full, interaction_type: 'complete2', correct_option_ids: ['2', '3'], prompt: 'He is ___ ___.' };
  assert.match(lessonHelpText(partial, 'translation-on-tap'), /dos palabras que faltan en orden.+tocando o arrastrando.+devolverla/);
  assert.match(lessonHelpText(full, 'translation-on-tap'), /coloca las palabras en orden.+tocando o arrastrando.+devolverla/);
  assert.doesNotMatch(lessonHelpText(full), /Toca la palabra que completa/);
});

test('a wrong construction waits for explicit retry while listening and missions retain their own lifecycle', () => {
  const card = construction('She is a girl.');
  assert.equal(awaitingConstructionRetry(card, 'wrong'), true);
  assert.equal(awaitingConstructionRetry({ ...card, interaction_type: 'complete2' }, 'wrong'), true);
  assert.equal(awaitingConstructionRetry(card, null), false);
  assert.equal(awaitingConstructionRetry(card, 'correct'), false);
  assert.equal(awaitingConstructionRetry({ ...card, stage: 'Listen' }, 'wrong'), false);
  assert.equal(awaitingConstructionRetry({ ...card, mission_game: {} }, 'wrong'), false);
  const mobile = fs.readFileSync(path.join(__dirname, '../src/screens/LessonScreen.tsx'), 'utf8');
  const web = fs.readFileSync(path.join(__dirname, '../../frontend/components/LessonPlayer.js'), 'utf8');
  for (const source of [mobile, web]) {
    assert.match(source, /const evaluateChoiceSelection = [\s\S]*?awaitingConstructionRetry\(currentCard,/);
    assert.match(source, /onRetry=\{resetMissionSelection\}/);
    const reset = source.slice(source.indexOf('const resetMissionSelection ='), source.indexOf('const resetMissionSelection =') + 600);
    assert.doesNotMatch(reset, /setScore|setWrongAttempts|setAttemptedCards|setCompletedCards|recordAttempt|logCardAttempt/,
      'Retry clears the current construction, never its attempt history or lesson score.');
  }
  const overlay = fs.readFileSync(path.join(__dirname, '../src/components/SentenceHelpOverlay.tsx'), 'utf8');
  for (const file of ['../src/components/SentenceConstruction.tsx', '../../frontend/components/SentenceConstruction.js']) {
    const source = fs.readFileSync(path.join(__dirname, file), 'utf8');
    assert.match(source, /const locked = (?:disabled \|\| )?result !== null/);
    assert.match(source, /result !== ['"]wrong['"] \? <(?:View|div)/, 'Undo must not dismiss a graded mistake.');
    assert.match(source, /history\.current = \[\];[^\n]+onRetry\(\)/, 'Retry clears movement history before resetting the attempt.');
    assert.match(source, /Reintentar/);
    assert.match(source, /styles\.wrongIcon[^<]*>×/, 'A wrong grade needs an explicit X, not color alone.');
    assert.match(source, /Respuesta incorrecta/, 'The wrong state needs an accessible label.');
    assert.match(source, /result !== ['"]wrong['"] \? <(?:Text|p)/, 'The wrong state must not repeat the instruction above the hint.');
    assert.doesNotMatch(source, /Lee la explicación de abajo/, 'The empty word bank must not repeat the feedback.');
    assert.match(source, /result === ['"]correct['"] \? <ConstructionCelebration/, 'Only a graded correct answer may celebrate.');
  }
  assert.match(overlay, /isReminder \? ui\(lang, 'Si necesitas ayuda en el futuro, solo toca el botón'\) : message/);
  assert.match(mobile, /<SentenceHelpOverlay[\s\S]*lessonHelpText\(currentCard, promptInteractionMode, lang\)/);
});

test('ordered routines, household verbs and the complete day question keep their grammar roles', () => {
  const targets = ['After that, I get dressed.', 'Finally, I go to school.', 'We wash our clothes.',
    'You open the door.', 'They close the door.', 'We clean the table.', 'Do you run in the park?',
    'What day is it today?'];
  for (const target of targets) {
    const card = construction(target);
    assert.ok(constructionTeachingPlan(card).supported, target);
    for (let a = 0; a < card.options.length; a++) for (let b = a + 1; b < card.options.length; b++) {
      assert.ok(constructionMistakeHint(card, swap(card, a, b)).startsWith('Pusiste'), `${target}: ${a}/${b}`);
    }
  }
  assert.match(hint('After that, I get dressed.', 0, 1), /“after” va antes de “that”/);
  assert.match(hint('Finally, I go to school.', 0, 1), /último paso/);
  assert.match(hint('What day is it today?', 0, 1), /qué día es/);
  assert.match(hint('What day is it today?', 3, 4), /hoy/);
  assert.match(hint('We wash our clothes.', 2, 3), /de quién es/);
});

test('single-blank day choices explain the actual competing meanings without requiring word order', () => {
  const pairs = [
    ['morning', 'evening', /mañana/, /tarde\/noche/],
    ['afternoon', 'morning', /tarde/, /mañana/],
    ['evening', 'afternoon', /tarde\/noche/, /tarde/],
    ['night', 'evening', /noche/, /tarde\/noche/],
  ];
  for (const [expected, selected, expectedMeaning, selectedMeaning] of pairs) {
    const card = { stage: 'Use', interaction_type: 'complete', prompt: 'It is ___.',
      correct_option_id: 'right', answer_audio_text: `It is ${expected}.`,
      options: [{ id: 'wrong', label: selected }, { id: 'right', label: expected }] };
    assert.equal(isOrderedCompletion(card), false);
    assert.equal(reviewSingleBlankCompletion(card, card.answer_audio_text), 1);
    const explanation = lessonMistakeHint(card, ['wrong']);
    assert.match(explanation, expectedMeaning);
    assert.match(explanation, selectedMeaning);
    assert.throws(() => reviewSingleBlankCompletion({ ...card, prompt: 'It ___ ___.' }, 'two blanks'));
    assert.throws(() => reviewSingleBlankCompletion({ ...card, answer_audio_text: 'It is something else.' }, 'stale answer'));
  }
});

test('every generated Use card retains its reviewed completion or construction checks', () => {
  const directory = path.join(__dirname, '../src/generated');
  const files = fs.readdirSync(directory).filter(file => /^lesson-.*\.json$/.test(file));
  const standards = JSON.parse(fs.readFileSync(path.join(__dirname, '../../docs/product/content-standards.json'), 'utf8')).courses.a1;
  let cards = 0, attempts = 0, progressiveChecks = 0, singleBlanks = 0, choiceMistakes = 0;
  for (const file of files) {
    const lesson = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
    const useCards = lesson.cards.filter(c => c.stage === 'Use' && !c.mission_game);
    const approvedChoices = standards.approved_use_choice_targets?.[lesson.id] || [];
    let approvedIndex = 0;
    for (const [useIndex, card] of useCards.entries()) {
      const context = `${file}/${card.slide_id}: ${card.answer_audio_text}`;
      if (!isOrderedCompletion(card)) {
        assert.equal(useIndex, approvedIndex, `${context}: approved word choices precede ordered constructions`);
        assert.equal(card.answer_audio_text, approvedChoices[approvedIndex], `${context}: single-word Use requires an exact course approval`);
        choiceMistakes += reviewSingleBlankCompletion(card, context);
        approvedIndex++;
        singleBlanks++;
        continue;
      }
      const plan = constructionTeachingPlan(card);
      assert.ok(plan.supported, `Add a reviewed teaching pattern before publishing ${context}`);
      assert.equal(plan.explanations.length, card.correct_option_ids.length, context);
      assert.ok(plan.explanations.every(Boolean), context);
      const tokens = plan.target.match(/[a-z]+(?:'[a-z]+)?/gi).map(word => word.toLowerCase());
      tokens.forEach((word, tokenIndex) => {
        if (!['am', 'is', 'are'].includes(word)) return;
        const actionIndex = tokenIndex + (tokens[tokenIndex + 1] === 'not' ? 2 : 1);
        if (!progressiveVerbs.includes(tokens[actionIndex])) return;
        const auxiliarySlot = plan.tokenSlots.indexOf(tokenIndex);
        const actionSlot = plan.tokenSlots.indexOf(actionIndex);
        if (auxiliarySlot < 0 || actionSlot < 0) return;
        const result = sentenceHint(card, swap(card, auxiliarySlot, actionSlot));
        assert.match(result, /es el auxiliar(?: y va antes del verbo|; “not” va antes del verbo)/, `${context}: ${result}`);
        assert.doesNotMatch(result, /descrip|describe|qué es el sujeto/, `${context}: ${result}`);
        progressiveChecks++;
      });
      assert.equal(lessonMistakeHint(card, card.correct_option_ids), '', context);
      cards++;
      const verify = attempt => {
        const actual = attempt.map(id => card.options.find(option => option.id === id).label);
        const first = plan.labels.findIndex((word, i) => word !== actual[i]);
        const result = lessonMistakeHint(card, attempt);
        assert.equal(result, sentenceHint(card, attempt), context);
        if (first < 0) { assert.equal(result, '', context); return; }
        assert.ok(result.startsWith(`Pusiste “${actual[first]}” donde va “${plan.labels[first]}”.`), `${context}: ${result}`);
        assert.match(result, /antes|después|primero|delante|entre|abre|abren|al final/i, `${context}: ${result}`);
        assert.doesNotMatch(result, /“\s*”|undefined|_{2,}|\[(?:blank|pausa)\]|sonido de|singular|plural|Escucha otra vez\. La palabra/, `${context}: ${result}`);
        assert.ok(result.length <= 230, `${context}: ${result.length} characters: ${result}`);
        attempts++;
      };
      for (let a = 0; a < plan.labels.length; a++) for (let b = a + 1; b < plan.labels.length; b++) verify(swap(card, a, b));
      verify([...card.correct_option_ids].reverse());
      verify([...card.correct_option_ids.slice(1), card.correct_option_ids[0]]);
    }
    assert.equal(approvedIndex, approvedChoices.length, `${file}: preserve every approved introductory Use choice`);
  }
  assert.equal(files.length, courseContract.lessonCount);
  assert.ok(cards >= 459, 'Do not silently reduce the course audit.');
  assert.ok(progressiveChecks > 0, 'The course must exercise progressive grammar semantics.');
  console.log(`Teaching guardrail checked ${cards} constructions, ${attempts} reachable wrong attempts, ${progressiveChecks} progressive verb pairs and ${singleBlanks} single-blank completions with ${choiceMistakes} wrong choices across ${files.length} lessons.`);
});
