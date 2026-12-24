import type { LessonCard } from './types';
import { spanishTranslationFor } from './sentenceTranslations';
import { constructionMistakeHint, isOrderedCompletion } from './constructionTeaching';
import { relationalChoiceHint } from './choiceTeaching';
import { germanChoiceHint } from './germanTeaching';
import { portugueseChoiceHint } from './portugueseTeaching';
import { spanishChoiceHint } from './spanishTeaching';
import { frenchChoiceHint } from './frenchTeaching';
import { hasWrittenMistakeHelp } from './helpLanguage';
import { ui, type UiLanguage } from './uiText';

const SUBJECT_LABELS: Record<string, string> = {
  'a baby': '“A baby” (un bebé)',
  'a brother': '“A brother” (un hermano)',
  'a child': '“A child” (un niño)',
  'a sister': '“A sister” (una hermana)',
  he: '“He” (él)',
  she: '“She” (ella)',
  'the baby': '“The baby” (el bebé)',
  'the boy': '“The boy” (el niño)',
  'the father': '“The father” (el padre)',
  'the girl': '“The girl” (la niña)',
  'the grandfather': '“The grandfather” (el abuelo)',
  'the grandmother': '“The grandmother” (la abuela)',
  'the man': '“The man” (el hombre)',
  'the mother': '“The mother” (la madre)',
  'the woman': '“The woman” (la mujer)',
};

const PLURAL_SUBJECT_LABELS: Record<string, string> = {
  children: '“Children” (los niños)',
  'the adults': '“The adults” (los adultos)',
  'the boy and the girl': '“The boy and the girl” (el niño y la niña)',
  'the brothers': '“The brothers” (los hermanos)',
  'the children': '“The children” (los niños)',
  'the grandparents': '“The grandparents” (los abuelos)',
  'the parents': '“The parents” (los padres)',
  'the sisters': '“The sisters” (las hermanas)',
  they: '“They” (ellos o ellas)',
};

const IDENTITY_CHOICE_LABELS: Record<string, string> = {
  adults: 'a los adultos',
  brothers: 'a los hermanos',
  children: 'a los niños',
  father: 'al padre',
  grandfather: 'al abuelo',
  grandmother: 'a la abuela',
  grandparents: 'a los abuelos',
  mother: 'a la madre',
  parents: 'a los padres',
  sisters: 'a las hermanas',
};

// Fixed phrases whose words are never explained one by one in a picture contrast.
const WHOLE_PHRASES = new Set(['good morning', 'good afternoon', 'good evening', 'good night']);

// Meanings of the actual answer contrasts, never inferred from asset filenames.
const MEANINGS: Record<string, string> = {
  adult: 'adulto', adults: 'adultos', baby: 'bebé', babies: 'bebés',
  boy: 'niño', girl: 'niña', man: 'hombre', woman: 'mujer', child: 'niño', children: 'niños',
  father: 'padre', mother: 'madre', parents: 'padres', grandfather: 'abuelo', grandmother: 'abuela',
  grandparents: 'abuelos', brother: 'hermano', brothers: 'hermanos', sister: 'hermana', sisters: 'hermanas', family: 'familia',
  // A1+ 1.4 (2026-10-31): the extended family.
  aunt: 'tía', uncle: 'tío', cousin: 'primo o prima',
  // A1+ 1.1 (2026-11-09): what people look like.
  tall: 'alto o alta', short: 'bajo o baja', old: 'mayor', young: 'joven',
  'long hair': 'pelo largo', beard: 'barba',
  // A1+ 1.2 (2026-11-10): what people do, with he/she and -s. This replaces A1's noun meaning of
  // "drinks" (bebidas), which no A1 hint used; a single key cannot hold both.
  drinks: 'toma o bebe', reads: 'lee', writes: 'escribe', eats: 'come', write: 'escribir',
  // A1+ 1.3 (2026-11-10): what two people do, with they/we and no -s.
  swim: 'nadar', swims: 'nada', runs: 'corre',
  // A1+ 1.5 (2026-11-11): brothers and sisters, older and younger.
  older: 'mayor', younger: 'menor',
  // A1 1.10 (2026-11-14): pets.
  dog: 'perro', cat: 'gato', bird: 'pájaro', rabbit: 'conejo', pet: 'mascota', pets: 'mascotas',
  // A1 1.11 (2026-11-14): friends and people.
  friend: 'amigo o amiga', friends: 'amigos', husband: 'esposo', wife: 'esposa', son: 'hijo', daughter: 'hija',
  person: 'persona', people: 'personas',
  // A1 2.11 (2026-11-14): big and small, new and used, same and different.
  big: 'grande', small: 'pequeño o pequeña', new: 'nuevo o nueva', used: 'usado o usada', same: 'igual', different: 'diferente',
  // A1 4.11 (2026-11-14): everyday verbs.
  make: 'hacer', see: 'ver', use: 'usar', find: 'encontrar', give: 'dar', come: 'venir',
  // A1 4.12 (2026-11-14): tomorrow and the week.
  now: 'ahora', tomorrow: 'mañana', days: 'días', week: 'semana', weekend: 'fin de semana', month: 'mes', months: 'meses', year: 'año',
  // A1 4.13 (2026-11-15): the first six months.
  january: 'enero', february: 'febrero', march: 'marzo', april: 'abril', may: 'mayo', june: 'junio',
  // A1 4.14 (2026-11-15): the last six months, and birthday.
  july: 'julio', august: 'agosto', september: 'septiembre', october: 'octubre', november: 'noviembre', december: 'diciembre',
  birthday: 'cumpleaños',
  // A1 4.15 (2026-11-15): more at home.
  apartment: 'apartamento', garden: 'jardín', floor: 'piso', wall: 'pared', stairs: 'escaleras', roof: 'techo',
  toilet: 'inodoro', key: 'llave',
  // A1+ 2.1 (2026-11-19): places people go.
  gym: 'gimnasio', pool: 'piscina', office: 'oficina',
  // A1+ 2.3 (2026-11-19): things people have.
  watch: 'reloj', wallet: 'cartera', headphones: 'audífonos', camera: 'cámara',
  // A1+ 2.4 (2026-11-19): the short forms of be, so "what's" is never read as a possessive.
  "what's": 'qué es', "it's": 'es', "isn't": 'no es',
  // A1+ 3.1-3.4 (2026-11-20): the short forms of be after a person, so "he's" is never read as a
  // possessive, and too in "Nice to meet you, too."
  "i'm": 'yo estoy o yo soy', "you're": 'tú estás o tú eres', "we're": 'nosotros estamos o somos',
  "he's": 'él está o él es', "she's": 'ella está o ella es', "they're": 'ellos están o son',
  "aren't": 'no están o no son', too: 'también',
  // A1+ 3.6-3.9 (2026-11-20): twins and both, languages, and where people work.
  twins: 'gemelos o gemelas', both: 'los dos o las dos', speaks: 'habla', english: 'inglés', language: 'idioma',
  drives: 'maneja',
  // A1+ 2.6-2.10 (2026-11-19): ordinal numbers, the -es and irregular plurals, favorite and ones.
  // first joined on 2026-12-01 (the first floor, el primer piso).
  first: 'primero', second: 'segundo', third: 'tercero', fourth: 'cuarto', fifth: 'quinto', sixth: 'sexto', seventh: 'séptimo',
  eighth: 'octavo', ninth: 'noveno', tenth: 'décimo',
  buses: 'autobuses', watches: 'relojes', men: 'hombres', women: 'mujeres',
  favorite: 'favorito', ones: 'los, las (más de uno)',
  // A1+ 2.11-2.13 (2026-11-20): comparatives with than, classroom commands, light and dark colors.
  taller: 'más alto o más alta', shorter: 'más bajo o más baja', bigger: 'más grande',
  smaller: 'más pequeño o más pequeña', than: 'que', light: 'claro', dark: 'oscuro',
  'sit down': 'sentarse', 'stand up': 'levantarse', 'sits down': 'se sienta', 'stands up': 'se levanta',
  studies: 'estudia',
  // A1 5.11 (2026-11-14): buying things.
  money: 'dinero', buy: 'comprar', pay: 'pagar', price: 'precio', cheap: 'barato o barata', expensive: 'caro o cara',
  // A1 5.12 (2026-11-15): the tens from thirty to one hundred.
  thirty: 'treinta', forty: 'cuarenta', fifty: 'cincuenta', sixty: 'sesenta', seventy: 'setenta', eighty: 'ochenta',
  ninety: 'noventa', hundred: 'cien',
  // A1+ 5.1-5.5 (2026-11-20): amounts (a lot of, a few, a little, not much), pasta, and agreeing with
  // So do I. / Neither do I.
  pasta: 'pasta', few: 'unos pocos o unas pocas', little: 'un poco', much: 'mucho o mucha',
  'lot of': 'mucho o mucha', so: 'también (a mí también)', neither: 'tampoco (a mí tampoco)',
  // A1+ Unit 5 (2026-11-23): the new foods, drinks and table things added after the user's review.
  lemon: 'limón', lemons: 'limones', pineapple: 'piña', pineapples: 'piñas', butter: 'mantequilla',
  lemonade: 'limonada', menu: 'menú', bill: 'cuenta', onion: 'cebolla', carrot: 'zanahoria',
  mushroom: 'champiñón', fork: 'tenedor', knife: 'cuchillo', spoon: 'cuchara',
  // A1+ 5.11 and 5.14 (2026-11-20): comparing prices, and a piece of.
  cheaper: 'más barato o más barata', 'more expensive': 'más caro o más cara', piece: 'pedazo',
  // A1 3.13 (2026-11-15): phone number and address.
  zero: 'cero', address: 'dirección',
  running: 'corriendo', walking: 'caminando', reading: 'leyendo', writing: 'escribiendo',
  eating: 'comiendo', drinking: 'bebiendo', cooking: 'cocinando', working: 'trabajando',
  studying: 'estudiando', playing: 'jugando', swimming: 'nadando', sleeping: 'durmiendo',
  sitting: 'sentado', talking: 'hablando',
  red: 'rojo', blue: 'azul', green: 'verde', yellow: 'amarillo', black: 'negro', white: 'blanco',
  // A1 2.13 (2026-11-15): four more colors, and very.
  brown: 'marrón', pink: 'rosa', purple: 'morado', gray: 'gris', very: 'muy',
  this: 'este, cerca', that: 'ese, lejos', these: 'estos, cerca', those: 'esos, lejos',
  one: 'uno', two: 'dos', three: 'tres', four: 'cuatro', five: 'cinco', six: 'seis', seven: 'siete',
  eight: 'ocho', nine: 'nueve', ten: 'diez', eleven: 'once', twelve: 'doce', thirteen: 'trece',
  fourteen: 'catorce', fifteen: 'quince', sixteen: 'dieciséis', seventeen: 'diecisiete',
  eighteen: 'dieciocho', nineteen: 'diecinueve', twenty: 'veinte',
  park: 'parque', school: 'escuela', store: 'tienda', house: 'casa', restaurant: 'restaurante',
  hospital: 'hospital', street: 'calle', bridge: 'puente', bus: 'autobús', car: 'automóvil',
  bike: 'bicicleta', book: 'libro', books: 'libros', pen: 'bolígrafo', pens: 'bolígrafos',
  phone: 'teléfono', phones: 'teléfonos', bag: 'bolsa', bags: 'bolsas', chair: 'silla', table: 'mesa', cars: 'automóviles',
  // A1 2.12 (2026-11-15): in the classroom.
  classroom: 'salón de clases', class: 'clase', student: 'estudiante', desk: 'pupitre', pencil: 'lápiz', paper: 'papel',
  notebook: 'cuaderno', or: 'o',
  bed: 'cama', bedroom: 'dormitorio', kitchen: 'cocina', 'living room': 'sala', 'dining room': 'comedor',
  computer: 'computadora', door: 'puerta', lamp: 'lámpara', doctor: 'médico', nurse: 'enfermero o enfermera',
  teacher: 'profesor o profesora', driver: 'conductor', farmer: 'agricultor', job: 'trabajo', name: 'nombre',
  mexico: 'México', mexican: 'mexicano o mexicana', spanish: 'español o española', 'the united states': 'Estados Unidos',
  'wake up': 'despertarse', 'get dressed': 'vestirse', 'wash my face': 'lavarme la cara',
  'brush my teeth': 'cepillarme los dientes', 'eat breakfast': 'desayunar', 'go to school': 'ir a la escuela',
  'go to work': 'ir al trabajo', 'come home': 'volver a casa', 'study english': 'estudiar inglés',
  sleep: 'dormir', work: 'trabajar', open: 'abrir', close: 'cerrar', clean: 'limpiar', clothes: 'ropa',
  'after that': 'después de eso', finally: 'por último',
  apple: 'manzana', apples: 'manzanas', banana: 'plátano', grapes: 'uvas', strawberry: 'fresa',
  bread: 'pan', egg: 'huevo', eggs: 'huevos', rice: 'arroz', milk: 'leche', fish: 'pescado',
  // A1 5.13 (2026-11-15): more food.
  meat: 'carne', cheese: 'queso', vegetables: 'verduras', potato: 'papa', tomato: 'tomate', salad: 'ensalada', soup: 'sopa',
  sandwich: 'sándwich',
  // A1 5.14 (2026-11-15): at the table.
  cup: 'taza', glass: 'vaso', bottle: 'botella', plate: 'plato', salt: 'sal', sugar: 'azúcar', cake: 'pastel', of: 'de',
  juice: 'jugo', water: 'agua', breakfast: 'desayuno', lunch: 'almuerzo', dinner: 'cena',
  drink: 'beber', coffee: 'café', tea: 'té', chicken: 'pollo',
  bananas: 'plátanos', oranges: 'naranjas', strawberries: 'fresas', pears: 'peras',
  fruit: 'fruta', food: 'comida', café: 'cafetería', cafe: 'cafetería',
  'me too': 'yo también',
  'me neither': 'yo tampoco',
  station: 'estación', pharmacy: 'farmacia', train: 'tren', taxi: 'taxi', walk: 'caminar',
  mall: 'centro comercial', supermarket: 'supermercado', airplane: 'avión', boat: 'barco',
  hotel: 'hotel', 'post office': 'oficina de correos', museum: 'museo',
  'movie theater': 'cine', 'bus stop': 'parada de autobús', airport: 'aeropuerto',
  going: 'yendo', 'get on': 'subir al transporte',
  'get off': 'bajar del transporte',
  'get in': 'entrar al auto o taxi', 'get out of': 'salir del auto o taxi',
  between: 'entre', 'across from': 'enfrente de', 'on the left': 'a la izquierda', 'on the right': 'a la derecha',
  'go past': 'pasar junto a', corner: 'esquina', stop: 'parar',
  ticket: 'boleto', take: 'tomar', which: 'cuál', 'next stop': 'próxima parada',
  leave: 'salir', arrive: 'llegar',
  left: 'izquierda', right: 'derecha', straight: 'recto, sin girar', cross: 'cruzar',
  leaves: 'sale', arrives: 'llega', afternoon: 'tarde', head: 'cabeza', eyes: 'ojos',
  mouth: 'boca', hands: 'manos', legs: 'piernas', feet: 'pies', ears: 'orejas', arms: 'brazos',
  nose: 'nariz', fingers: 'dedos de las manos', toes: 'dedos de los pies',
  coat: 'abrigo', sweater: 'suéter', scarf: 'bufanda', gloves: 'guantes', shorts: 'pantalones cortos',
  // A1 7.9 (2026-11-15): good and bad days. good has no entry: one would change the reviewed Good morning feedback.
  good: 'bueno o buena', bad: 'malo o mala', great: 'muy bien', fine: 'bien', sick: 'enfermo o enferma',
  angry: 'enojado o enojada', afraid: 'con miedo',
  // A1 7.10 (2026-11-15): seasons.
  spring: 'primavera', summer: 'verano', fall: 'otoño', winter: 'invierno', sun: 'sol', snow: 'nieve',
  warm: 'templado',
  // A1 7.11 (2026-11-15): outdoors.
  tree: 'árbol', flower: 'flor', river: 'río', sea: 'mar', beach: 'playa', mountain: 'montaña', lake: 'lago', sky: 'cielo',
  // A1 7.12 (2026-11-15): farm and wild animals.
  cow: 'vaca', horse: 'caballo', sheep: 'oveja', pig: 'cerdo', lion: 'león', elephant: 'elefante', snake: 'serpiente',
  monkey: 'mono',
  // A1 7.13 (2026-11-15): sports and music.
  sport: 'deporte', ball: 'pelota', team: 'equipo', game: 'partido', tennis: 'tenis', sing: 'cantar', song: 'canción',
  guitar: 'guitarra',
  // A1 3.14 (2026-11-16): more jobs.
  waiter: 'mesero', 'police officer': 'policía', artist: 'artista', singer: 'cantante', worker: 'trabajador',
  mechanic: 'mecánico o mecánica',
  // A1 6.13 (2026-11-16): in the city.
  city: 'ciudad', town: 'pueblo', road: 'carretera', market: 'mercado', building: 'edificio', map: 'mapa',
  drive: 'manejar', visit: 'visitar',
  weather: 'tiempo atmosférico', fast: 'rápido', speak: 'hablar',
  draw: 'dibujar', paint: 'pintar', dance: 'bailar', 'ride a bike': 'andar en bicicleta',
  'take photos': 'tomar fotos', 'play football': 'jugar al fútbol',
  'watch tv': 'ver televisión', 'listen to music': 'escuchar música',
  jacket: 'chaqueta', happy: 'feliz', sad: 'triste', tired: 'cansado', hungry: 'hambriento',
  thirsty: 'sediento', shirt: 'camisa', pants: 'pantalones', dress: 'vestido', socks: 'calcetines',
  sunny: 'soleado', rainy: 'lluvioso', hot: 'caluroso', cold: 'frío', windy: 'con viento',
  umbrella: 'paraguas', boots: 'botas', hat: 'sombrero', 'watching tv': 'ver televisión',
  'listening to music': 'escuchar música', read: 'leer', play: 'jugar', help: 'ayuda',
  understand: 'entender', repeat: 'repetir', slowly: 'despacio', bathroom: 'baño',
  home: 'hogar', sofa: 'sofá', window: 'ventana', library: 'biblioteca', bank: 'banco',
  orange: 'naranja', pear: 'pera', cloudy: 'nublado', shoes: 'zapatos', skirt: 'falda',
  near: 'cerca', far: 'lejos', hello: 'hola', goodbye: 'adiós', morning: 'mañana',
  evening: 'tarde/noche', pm: 'después del mediodía',
  under: 'debajo', on: 'encima', in: 'dentro', yes: 'sí', no: 'no',
  monday: 'lunes', tuesday: 'martes', wednesday: 'miércoles', thursday: 'jueves',
  friday: 'viernes', saturday: 'sábado', sunday: 'domingo',
  ana: 'Ana', luis: 'Luis', sofia: 'Sofía', diego: 'Diego',
  canada: 'Canadá', spain: 'España', american: 'estadounidense', canadian: 'canadiense',
  dressed: 'vestido', wake: 'despertarse',
  'thank you': 'gracias', 'here you are': 'aquí tienes',
  'good morning': 'buenos días', 'how much': 'cuánto cuesta',
  what: 'qué', where: 'dónde', who: 'quién', time: 'hora', day: 'día', today: 'hoy',
  'next to': 'al lado de', 'far from': 'lejos de',
  'need': 'necesitar', 'needs': 'necesita', 'want': 'querer', 'wants': 'quiere',
  'can': 'puede', 'cannot': 'no puede',
  i: 'yo', you: 'tú', we: 'nosotros', they: 'ellos', he: 'él', she: 'ella',
  his: 'de él', her: 'de ella', your: 'tu', my: 'mi', us: 'Estados Unidos',
  // A1+ 1.10 (2026-11-18): its, the possessive for an animal or a thing (Its name is Max.).
  its: 'de un animal o una cosa',
  // A1+ 1.11 (2026-11-18): object pronouns after a verb or with (She reads with them.).
  him: 'a él', them: 'a ellos o a ellas',
  cooks: 'cocina', plays: 'juega',
  our: 'nuestro', their: 'de ellos', mine: 'mío', yours: 'tuyo', ours: 'nuestro', have: 'tener', has: 'tiene',
  // A1+ 3.12 (2026-11-20): possessive pronouns after Whose…? (It's hers. / They're theirs.).
  hers: 'de ella', theirs: 'de ellos',
  // A1+ 4.1 (2026-11-20): which floor of a house someone is on (She's upstairs.).
  upstairs: 'arriba, en el piso de arriba', downstairs: 'abajo, en el piso de abajo',
  // A1+ 4.3 (2026-11-20): where a pet is, seen from the camera (Luna is behind the door.).
  behind: 'detrás de', 'in front of': 'delante de',
  // A1+ 4.7-4.9 (2026-11-20): the past with -ed (She cleaned the table yesterday. / Luis worked on Saturday.).
  cleaned: 'limpió', washed: 'lavó', opened: 'abrió', worked: 'trabajó', watched: 'vio', painted: 'pintó',
  yesterday: 'ayer',
  // A1+ 4.10 (2026-11-20): What time do you start work? / I finish work at six o'clock.
  'start work': 'empezar a trabajar', 'finish work': 'terminar de trabajar',
  // A1+ 4.12 (2026-11-21): how often, at the end of the sentence (Diego runs once a week.).
  once: 'una vez', twice: 'dos veces', paints: 'pinta',
  // A1+ 7.1-7.5 (2026-11-20): what hurts, why and because, what people are wearing, the weather happening
  // now, and putting clothes on and taking them off.
  hurts: 'duele', hurt: 'duelen', because: 'porque', wearing: 'llevando puesto', raining: 'lloviendo',
  snowing: 'nevando', 'put on': 'ponerse', 'take off': 'quitarse', 'putting on': 'poniéndose',
  'taking off': 'quitándose',
  // A1+ 7.6 (2026-11-20): what people like doing, like/likes + -ing (She likes dancing.).
  dancing: 'bailar', painting: 'pintar', drawing: 'dibujar', 'riding her bike': 'andar en bicicleta',
  'riding my bike': 'andar en bicicleta', 'taking photos': 'tomar fotos', 'playing football': 'jugar al fútbol',
  // A1+ 7.9 (2026-11-20): being sick, have/has + an illness and feel/feels.
  headache: 'dolor de cabeza', stomachache: 'dolor de estómago', cough: 'tos', fever: 'fiebre', feel: 'sentirse',
  feels: 'se siente',
  // A1+ 7.11 (2026-11-20): the top of three with the + -est.
  tallest: 'el más alto o la más alta', shortest: 'el más bajo o la más baja', biggest: 'el más grande o la más grande',
  smallest: 'el más pequeño o la más pequeña',
  // A1+ 7.13 (2026-11-20): what people are good at.
  'good at': 'bueno o buena para', singing: 'cantar',
  // A1+ 7.12 (2026-11-20): what people and animals can do.
  climb: 'trepar',
  // A1+ 7.7 (2026-11-20): polite invitations.
  party: 'fiesta', busy: 'ocupado u ocupada', "i'd love to": 'me encantaría',
  // A1+ 7.2, 7.3, 7.4 and 7.13 (2026-11-24): the words added after the Unit 7 review.
  excited: 'emocionado o emocionada', worried: 'preocupado o preocupada', jeans: 'jeans',
  shining: 'brillando', wet: 'mojado o mojada', basketball: 'básquetbol', piano: 'piano',
  // A2 1.6-1.10 (2026-12-03): what people are like, years and life events.
  funny: 'divertido o divertida', quiet: 'callado o callada', shy: 'tímido o tímida', kind: 'amable',
  friendly: 'simpático o simpática', serious: 'serio o seria', lazy: 'perezoso o perezosa',
  polite: 'educado o educada', moved: 'se mudó', 'moved to': 'se mudó a', 'lived in': 'vivía en', stayed: 'se quedó', traveled: 'viajó', life: 'vida',
  ago: 'hace (tiempo)', thousand: 'mil',
  // A2 1.11-1.14 (2026-12-03): had and went, relationships, life events and childhood.
  // go, meet and lived stay unglossed: alone they would replace the better hints of go past, Nice to meet
  // you and lived in on older cards.
  had: 'tenía o tuvo', went: 'fue o fuimos',
  married: 'casado o casada', single: 'soltero o soltera', boyfriend: 'novio', girlfriend: 'novia',
  wedding: 'boda', couple: 'pareja', met: 'se conocieron', 'got married': 'se casaron',
  'grew up': 'creció', church: 'iglesia',
  // A1+ 7.8 (2026-11-20): polite repair and asking what a word means.
  means: 'significa', mean: 'significar',
  grandchildren: 'nietos',
  cook: 'cocinero', brush: 'cepillar', wash: 'lavar',
  study: 'estudiar', run: 'correr', goes: 'va', walks: 'camina', likes: 'le gusta',
  // A1+ Unit 6 (2026-11-20): places, transport and travel things around town (Is there a bakery near here?).
  bakery: 'panadería', bookstore: 'librería', 'police station': 'estación de policía', 'gas station': 'gasolinera',
  subway: 'metro', motorcycle: 'moto', platform: 'andén', gate: 'puerta de embarque', passport: 'pasaporte',
  suitcase: 'maleta', backpack: 'mochila', opposite: 'enfrente de', along: 'por la orilla de',
  'one-way': 'sencillo, solo de ida', 'round-trip': 'redondo, de ida y vuelta', late: 'tarde', early: 'temprano',
  'on time': 'a tiempo', reservation: 'reservación', elevator: 'elevador',
  // A1+ 6.7 review fix (2026-11-23): two turning points with no shop.
  'traffic light': 'semáforo', crosswalk: 'cruce peatonal',
  '1': 'uno', '2': 'dos', '3': 'tres', '4': 'cuatro', '5': 'cinco',
  '6': 'seis', '7': 'siete', '8': 'ocho', '9': 'nueve', '10': 'diez', '11': 'once', '12': 'doce',
  mon: 'lunes', tue: 'martes', wed: 'miércoles', thu: 'jueves',
  // sun is the 7.10 word (sol); no lesson shows the weekday abbreviation Sun.
  fri: 'viernes', sat: 'sábado',
  night: 'noche', pair: 'dos personas', only: 'sin girar', then: 'después',
  crossing: 'cruce', crosses: 'cruza', stops: 'se detiene',
  allowed: 'permitido', blocked: 'bloqueado',
  accepts: 'acepta', declines: 'rechaza', request: 'pedido', handoff: 'entrega',
  invites: 'invita', tv: 'televisión',
  rain: 'lluvia', next: 'al lado',
  asks: 'pregunta', slow: 'despacio', speech: 'habla',
};

function normalized(value?: string | null) {
  return String(value || '').trim().toLowerCase().replace(/[?.!,]+$/g, '');
}

// A1+ 3.10 (2026-11-20): hair is long or short (largo, corto); alone, short is A1+ 1.1's height (bajo o baja).
const HAIR_LENGTH: Record<string, string> = { long: 'largo', short: 'corto' };
// A1+ 4.2 (2026-11-20): after be, on and off say whether a lamp, a TV or a computer works (The TV is off.).
const SWITCH_STATE: Record<string, string> = { on: 'prendido o encendido', off: 'apagado' };
const wordMeaning = (text: string) => meaning(text);

// A1+ 5.12 (2026-11-20): a number from twenty-one to ninety-nine is its ten and its unit ("cuarenta y cinco").
const TENS: Record<string, string> = {
  twenty: 'veinti', thirty: 'treinta', forty: 'cuarenta', fifty: 'cincuenta', sixty: 'sesenta', seventy: 'setenta',
  eighty: 'ochenta', ninety: 'noventa',
};
const UNITS: Record<string, string> = {
  one: 'uno', two: 'dos', three: 'tres', four: 'cuatro', five: 'cinco', six: 'seis', seven: 'siete', eight: 'ocho',
  nine: 'nueve',
};
function compoundNumber(key: string) {
  const [ten, unit] = key.split('-');
  if (!TENS[ten] || !UNITS[unit]) return '';
  return ten === 'twenty' ? `${TENS[ten]}${UNITS[unit].replace(/^dos$/, 'dós').replace(/^tres$/, 'trés').replace(/^seis$/, 'séis')}` : `${TENS[ten]} y ${UNITS[unit]}`;
}

function meaning(text: string) {
  const key = normalized(text);
  if (MEANINGS[key]) return MEANINGS[key];
  const compound = compoundNumber(key);
  if (compound) return compound;
  // A possessive names its owner: "Ana's" is “de Ana”.
  const owner = /^(.+)'s$/.exec(key.replace(/’/g, "'"))?.[1];
  if (owner && MEANINGS[owner]) return `de ${MEANINGS[owner]}`;
  const translated = spanishTranslationFor(text);
  return translated.includes('Traducción no disponible') ? '' : translated.replace(/[.]+$/, '');
}

function contrast(correct: string, wrong: string) {
  const correctWords = normalized(correct).split(/\s+/);
  const wrongWords = normalized(wrong).split(/\s+/);
  while (correctWords.length && wrongWords.length && correctWords[0] === wrongWords[0]) {
    correctWords.shift(); wrongWords.shift();
  }
  while (correctWords.length && wrongWords.length && correctWords[correctWords.length - 1] === wrongWords[wrongWords.length - 1]) {
    correctWords.pop(); wrongWords.pop();
  }
  return [correctWords.join(' '), wrongWords.join(' ')];
}

const PERSON_PRONOUNS: Record<string, { meaning: string; scope: string }> = {
  he: { meaning: 'él', scope: 'solo del niño o del hombre' },
  she: { meaning: 'ella', scope: 'solo de la niña o de la mujer' },
  they: { meaning: 'ellos', scope: 'de dos o más personas' },
};

// Reviewed descriptions for image-only choices whose semantic IDs cannot be
// explained accurately by a single vocabulary contrast.
const IMAGE_CHOICE_MEANINGS: Record<string, string> = {
  // A1+ 2.12 (2026-11-20): classroom commands, each pictured by a student doing it.
  'please sit down': 'sentarse', 'please stand up': 'levantarse', 'write your name': 'escribir tu nombre',
  "don't eat in the classroom": 'no comer en el salón de clases', "don't use your phone": 'no usar el teléfono',
  "don't write on the desk": 'no escribir en el pupitre',
  // A1+ 2.14 (2026-11-20): the review's photos of new people, each named whole.
  'the woman goes to the gym': 'una mujer que va al gimnasio', 'he goes to work by bike': 'un hombre que va al trabajo en bicicleta',
  'she has a camera': 'una chica con una cámara', 'he lives on the third floor': 'un niño que vive en el tercer piso',
  'she wants the yellow ones': 'una mujer que quiere las manzanas amarillas',
  'her favorite color is yellow': 'una mujer cuyo color favorito es el amarillo',
  'the girl is taller than the boy': 'una niña más alta que un niño', 'her shirt is light blue': 'una camisa azul claro',
  'the women have watches': 'dos mujeres con relojes',
  'luis go work': 'Luis yendo al trabajo', 'luis work': 'Luis trabajando',
  like: 'algo que le gusta', 'do not like': 'algo que no le gusta',
  'likes bananas': 'gusto por los plátanos', 'likes apples': 'gusto por las manzanas',
  'server hands drink': 'la entrega de una bebida',
  'learner requests drink': 'una petición de bebida',
  'crosses and stops at hospital': 'cruzar y detenerse en el hospital',
  'crosses and passes hospital': 'cruzar y pasar de largo el hospital',
  'pair cannot enter train station': 'dos personas que no pueden tomar el tren',
  'pair boards train': 'dos personas que suben al tren',
  'pair can go by bus': 'dos personas que pueden ir en autobús',
  'pair cannot go by bus': 'dos personas que no pueden ir en autobús',
  'gets attention': 'pedir atención con cortesía',
  'says goodbye': 'despedirse',
  'likes listening to music': 'gusto por escuchar música',
  'likes watching tv': 'gusto por ver televisión',
  'likes reading': 'gusto por leer', 'likes tv': 'gusto por ver televisión',
  'likes music': 'gusto por escuchar música', 'rejects tv': 'rechazo a ver televisión',
  'invites tv': 'una invitación a ver televisión',
  'invites music': 'una invitación a escuchar música',
  'invites reading': 'una invitación a leer',
  'invites playing': 'una invitación a jugar',
  'invites swimming': 'una invitación a nadar',
  // A1+ 1.9 (2026-11-18): Ana's cousin with the grandparents against the cousin at his own door.
  'who does your cousin live with he lives with my grandparents': 'el primo con los abuelos',
  'where does your cousin live he lives in mexico': 'el primo en su casa de México',
  'does not understand': 'alguien que no entiende',
  'hobbies music': 'gusto por escuchar música',
  'wakes morning': 'despertarse por la mañana',
  // A1+ 1.8 (2026-11-13): each evening photo names the habit it shows; "cook" here is the verb, not A1's cocinero.
  'i cook dinner': 'cocinar la cena', 'i eat dinner at a restaurant': 'cenar en un restaurante',
  'i watch tv in the evening': 'ver televisión por la noche', 'i read books in the evening': 'leer libros por la noche',
  // Unit 6 asking for help: each caption-free picture names the request it shows.
  'excuse me': 'llamar la atención con cortesía', 'can you help me': 'pedir ayuda',
  'sorry no': 'decir que no con cortesía',
  // Unit 6 directions: each caption-free route picture names the direction it shows.
  stop: 'detenerse', 'cross the street': 'cruzar la calle', 'go straight': 'seguir recto',
  'turn left': 'girar a la izquierda', 'turn right': 'girar a la derecha',
  // Unit 7 invitations: each caption-free picture names the invitation or proposal it shows.
  'do you want to play': 'una invitación a jugar', 'do you want to read': 'una invitación a leer',
  'do you want to watch tv': 'una invitación a ver televisión',
  'do you want to listen to music': 'una invitación a escuchar música',
  "let's play": 'una propuesta para jugar', "let's watch tv": 'una propuesta para ver televisión',
  "let's listen to music": 'una propuesta para escuchar música',
  "let's read": 'una propuesta para leer',
  // Unit 5 review contrasts: each caption-free pair names what its picture shows.
  'likes fish': 'gusto por el pescado', 'dislikes fish': 'rechazo al pescado',
  'dislikes bananas': 'rechazo a los plátanos', 'dislikes milk': 'rechazo a la leche',
  'likes and needs': 'algo que gusta y se necesita', 'wants juice': 'querer jugo',
  'eggs breakfast': 'huevos en el desayuno', 'tea breakfast': 'té en el desayuno',
  'tea dinner': 'té en la cena', 'rice lunch': 'arroz en el almuerzo',
  'rice dinner': 'arroz en la cena', 'meals': 'el desayuno, el almuerzo y la cena',
  'three red apples': 'tres manzanas rojas', 'two red apples': 'dos manzanas rojas',
  'five oranges': 'cinco naranjas', 'fruit plate': 'un plato de fruta',
  'pair wants two eggs': 'dos personas que quieren dos huevos',
  'pair wants three eggs': 'dos personas que quieren tres huevos',
  'pair wants two apples': 'dos personas que quieren dos manzanas',
  'boy wants two eggs': 'un niño que quiere dos huevos',
  'price two dollars': 'un precio de dos dólares',
  'price four dollars': 'un precio de cuatro dólares',
  'seven dollars': 'un precio de siete dólares',
  'coffee five': 'un café de cinco dólares', 'coffee seven': 'un café de siete dólares',
  'cafe order': 'la entrega de un café', 'yes please': 'aceptar lo que ofrecen',
  'food and drinks': 'comida y bebidas', cafe: 'un café',
  understands: 'alguien que sí entiende',
};

// Reviewed, compact meanings for whole-sentence contrasts that cannot be
// reduced to one changed word. New generated pairs must extend this table or
// supply an equally specific teaching pattern; the course gate audits both.
const CHOICE_CONCEPTS: Record<string, string> = {
  'a strawberry': 'una fresa', grapes: 'uvas',
  'an adult': 'una persona adulta', 'a boy': 'un niño', 'a girl': 'una niña',
  'i am canadian': 'mi nacionalidad canadiense', 'i am from canada': 'mi origen en Canadá',
  'they are babies': 'varios bebés', 'he is a baby': 'un solo niño bebé',
  'she is a baby': 'una sola niña bebé',
  'i walk': 'caminar', 'i go by bike': 'ir en bicicleta',
  'yes': 'aceptar',
  'it is rainy i need an umbrella': 'lluvia y un paraguas',
  'do you want to read': 'una invitación a leer',
  'do you want to watch tv': 'una invitación a ver televisión',
  'do you want to play': 'una invitación a jugar',
  'do you want to listen to music': 'una invitación a escuchar música',
  "let's watch tv ok": 'aceptar la propuesta', "let's watch tv sorry no": 'rechazar la propuesta',
  'i do not understand': 'que no entiendo',
  'i do not like music': 'que no me gusta la música',
  'i like listening to music': 'que me gusta escuchar música',
  'can you help me': 'una petición de ayuda', 'coffee please': 'un pedido de café',
  'coffee please no thank you': 'café y un rechazo', 'coffee please thank you': 'café y agradecimiento',
  'cross the street': 'cruzar la calle', 'cross the street stop': 'cruzar la calle y detenerse',
  'go straight': 'seguir recto', 'turn left': 'girar a la izquierda', 'turn right': 'girar a la derecha',
  'go straight turn right': 'seguir recto y girar a la derecha',
  'go straight turn left': 'seguir recto y girar a la izquierda',
  'i cannot walk there': 'no poder caminar hasta allá',
  'stop': 'detenerse',
  'do you want to play sorry no': 'una invitación rechazada',
  'do you want to play yes thank you': 'una invitación aceptada',
  'excuse me': 'pedir atención con cortesía',
  'excuse me can you help me': 'pedir ayuda con cortesía',
  'excuse me i need help': 'decir que necesito ayuda',
  'i need help': 'que necesito ayuda',
  'goodbye my name is ana': 'despedirse y presentarse',
  'he is a brother': 'un hermano', 'he is not cooking': 'él no está cocinando',
  'he is studying': 'él está estudiando', 'he is the boy': 'el niño',
  'hello water please': 'saludar y pedir agua', 'here you are': 'entregar algo',
  'how are you': 'cómo está alguien', 'how much is it': 'el precio',
  'how old are you': 'la edad', 'i am eighteen years old': 'tener dieciocho años',
  'i am from mexico': 'ser de México', 'i do not like bread': 'que no me gusta el pan',
  'i drink tea for breakfast': 'beber té en el desayuno',
  'i eat bread for breakfast': 'comer pan en el desayuno',
  'i like rice': 'que me gusta el arroz', 'it is a book': 'un libro',
  'it is rainy at night': 'lluvia por la noche', 'it is rainy in the morning': 'lluvia por la mañana',
  'it is rainy i need boots': 'lluvia y botas', 'it is windy i need a jacket': 'viento y una chaqueta',
  'my name is ana': 'presentarme como Ana', 'my name is luis': 'presentarme como Luis',
  'no thank you': 'rechazar con cortesía', 'please repeat': 'pedir que repitan',
  'please speak slowly': 'pedir que hablen despacio',
  'she is a sister': 'una hermana', 'she is cooking': 'ella está cocinando',
  'she is not studying': 'ella no está estudiando', 'she is the girl': 'la niña',
  'sorry no': 'rechazar con una disculpa', 'sorry no thank you': 'rechazar y agradecer',
  'tea please': 'un pedido de té', 'thank you goodbye': 'agradecer y despedirse',
  'thank you here you are': 'agradecer y entregar algo',
  'that is her car': 'su auto, señalado de lejos',
  'that is his book': 'su libro, señalado de lejos',
  'the baby is sleeping': 'el bebé durmiendo', 'the boy': 'solo un niño',
  'the boy and the girl': 'el niño y la niña juntos',
  'the boy and the girl are running': 'el niño y la niña corriendo',
  'the boy and the girl are running they are running': 'dos niños corriendo',
  'the boy is eating he is eating': 'un niño comiendo',
  'the father is talking': 'el padre hablando', 'the girl': 'solo una niña',
  'the girl is writing': 'la niña escribiendo',
  'the girl is writing she is writing': 'una niña escribiendo',
  'the grandparents and the grandchildren are family': 'abuelos y nietos como familia',
  'the grandparents are sitting and talking': 'los abuelos sentados y hablando',
  'the man': 'un hombre', 'the man is reading he is reading': 'un hombre leyendo',
  'the parents and the children are a family': 'padres e hijos como familia',
  'the sister is playing': 'una hermana jugando', 'the sisters are playing': 'las hermanas jugando',
  'the train arrives at four in the afternoon': 'el tren llegando a las cuatro de la tarde',
  'the train leaves at four at night': 'el tren saliendo a las cuatro de la noche',
  'there are two bags under the table': 'dos bolsas debajo de la mesa',
  'there are two books under the table': 'dos libros debajo de la mesa',
  'there are two chairs in the dining room': 'dos sillas en el comedor',
  'there is a bed in the bedroom': 'una cama en el dormitorio',
  'they are a book': 'personas descritas como un libro',
  'they are brothers': 'varios hermanos', 'they are not sleeping': 'varias personas que no duermen',
  'they are sisters': 'varias hermanas', 'they are working': 'varias personas trabajando ahora',
  'they work every day': 'varias personas que trabajan a diario',
  'this is my book': 'mi libro, señalado de cerca',
  'this is the dining room': 'el comedor', 'this is the living room': 'la sala',
  'this is your car': 'tu auto, señalado de cerca',
  'we are talking': 'nosotros hablando ahora',
  'we study english every day': 'nosotros estudiando inglés a diario',
  'what is it': 'qué es un objeto', 'what is your job': 'cuál es tu trabajo',
  'what is your name': 'cómo te llamas',
  'what is your name my name is ana': 'preguntar el nombre y responder Ana',
  'where are you from': 'de dónde eres',
  'where is the bathroom': 'dónde está el baño',
  'where is the book': 'dónde está el libro',
  'where is the store': 'dónde está la tienda',
  'who is he': 'quién es él', 'who is she': 'quién es ella',
  ok: 'aceptar la propuesta',
  'yes please': 'aceptar con cortesía', 'yes thank you': 'aceptar y agradecer',
  'thank you': 'agradecer',
};

function choiceConcept(text: string) {
  return CHOICE_CONCEPTS[normalized(text).replace(/[?.!,]/g, '')];
}

function sentenceChoiceContrast(card: LessonCard, correct: string, wrong: string): string {
  const expected = choiceConcept(correct);
  const selected = choiceConcept(wrong);
  if (!expected || !selected || expected === selected) return '';
  if (/^a2|^listen/.test(card.interaction_type || '')) {
    return `Tu opción dice “${selected}”; escuchas “${expected}”.`;
  }
  if (/^t2|image$/.test(card.interaction_type || '')) {
    return `La imagen elegida muestra “${selected}”; la frase pide “${expected}”.`;
  }
  return `Tu opción dice “${selected}”; la imagen muestra “${expected}”.`;
}

// A1+ 4.7-4.10 (2026-11-20): the past against the present, did against do or does, didn't against what did
// happen, and half past against o'clock. Each rule needs two choices that differ only there.
const PAST_FORMS: Record<string, string> = {
  cleaned: 'clean', washed: 'wash', opened: 'open', worked: 'work', watched: 'watch', painted: 'paint',
};

function pastTenseContrast(expected: string, selected: string): string {
  const words = (text: string) => text.replace(/[?.!,]/g, '').split(/\s+/).filter(Boolean);
  const [right, wrong] = [words(expected), words(selected)];
  const title = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
  if (right.length === wrong.length && right[0] !== wrong[0] && right.slice(1).join(' ') === wrong.slice(1).join(' ')) {
    if (right[0] === 'did' && ['do', 'does'].includes(wrong[0])) {
      return `“${title(wrong[0])}” pregunta por lo que pasa siempre; aquí la pregunta es por el pasado, con “Did”.`;
    }
    if (wrong[0] === 'did' && ['do', 'does'].includes(right[0])) {
      return `“Did” pregunta por el pasado; aquí la pregunta es por lo que pasa siempre, con “${title(right[0])}”.`;
    }
  }
  const short = /^(yes|no),? (i|you|he|she|it|we|they) (did|didn't|do|don't|does|doesn't)$/;
  const [rightShort, wrongShort] = [short.exec(words(expected).join(' ')), short.exec(words(selected).join(' '))];
  if (rightShort && wrongShort && rightShort[1] === wrongShort[1] && rightShort[2] === wrongShort[2]
      && rightShort[3] !== wrongShort[3] && [rightShort[3], wrongShort[3]].some(word => word.startsWith('did'))) {
    return rightShort[3].startsWith('did')
      ? `“${wrongShort[3]}” responde sobre lo que pasa siempre; la pregunta es por el pasado, por eso decimos “${rightShort[3]}”.`
      : `“${wrongShort[3]}” responde sobre el pasado; la pregunta es por lo que pasa siempre, por eso decimos “${rightShort[3]}”.`;
  }
  if (rightShort && wrongShort && rightShort[2] === wrongShort[2] && rightShort[1] !== wrongShort[1]
      && rightShort[3].startsWith('did') && wrongShort[3].startsWith('did')) {
    return rightShort[1] === 'yes'
      ? `Tu opción responde “No”; aquí la respuesta es sí, por eso decimos “${rightShort[1] === 'yes' ? 'Yes' : 'No'}, ${rightShort[2]} ${rightShort[3]}”.`
      : `Tu opción responde “Yes”; aquí la respuesta es no, por eso decimos “No, ${rightShort[2]} ${rightShort[3]}”.`;
  }
  // The same sentence with the -ed past against the present of the same verb.
  const pastIndex = right.findIndex(word => PAST_FORMS[word]);
  const presentIndex = wrong.findIndex(word => PAST_FORMS[word]);
  if (pastIndex >= 0 && presentIndex < 0) {
    const base = PAST_FORMS[right[pastIndex]];
    const present = wrong.find(word => [base, `${base}s`, `${base}es`].includes(word));
    if (present) return `“${present}” es presente, lo que pasa siempre; aquí es “${right[pastIndex]}” (${meaning(right[pastIndex])}), el pasado con -ed.`;
  }
  if (presentIndex >= 0 && pastIndex < 0) {
    const base = PAST_FORMS[wrong[presentIndex]];
    const present = right.find(word => [base, `${base}s`, `${base}es`].includes(word));
    if (present) return `“${wrong[presentIndex]}” es pasado; aquí es “${present}”, el presente, lo que pasa siempre.`;
  }
  // didn't + the base against the -ed past of the same verb.
  const not = right.indexOf("didn't");
  if (not >= 0 && presentIndex >= 0 && PAST_FORMS[wrong[presentIndex]] === right[not + 1]) {
    return `Tu opción dice que sí pasó (“${wrong[presentIndex]}”); aquí se niega con “didn't ${right[not + 1]}”.`;
  }
  const wrongNot = wrong.indexOf("didn't");
  if (wrongNot >= 0 && pastIndex >= 0 && PAST_FORMS[right[pastIndex]] === wrong[wrongNot + 1]) {
    return `Tu opción lo niega con “didn't”; aquí sí pasó: “${right[pastIndex]}”.`;
  }
  // half past against o'clock for the same hour.
  const half = /\bhalf past (\w+)\b/;
  const whole = /\b(\w+) o'clock\b/;
  const [rightHalf, wrongHalf, rightWhole, wrongWhole] = [half.exec(expected), half.exec(selected),
    whole.exec(expected), whole.exec(selected)];
  if (rightHalf && wrongWhole && rightHalf[1] === wrongWhole[1]) {
    return `“${wrongWhole[0]}” es la hora en punto; aquí es “${rightHalf[0]}”, ${meaning(rightHalf[1]) ? `las ${meaning(rightHalf[1])} y media` : 'la hora y media'}.`;
  }
  if (rightWhole && wrongHalf && rightWhole[1] === wrongHalf[1]) {
    return `“${wrongHalf[0]}” es la hora y media; aquí es “${rightWhole[0]}”, ${meaning(rightWhole[1]) ? `las ${meaning(rightWhole[1])} en punto` : 'la hora en punto'}.`;
  }
  // A1+ 4.11: after a verb, it stands for one thing and them for several; the picture shows how many.
  const changed = right.length === wrong.length ? right.flatMap((word, index) => word === wrong[index] ? [] : [index]) : [];
  if (changed.length === 1 && new Set([right[changed[0]], wrong[changed[0]]]).size === 2
      && ['it', 'them'].includes(right[changed[0]]) && ['it', 'them'].includes(wrong[changed[0]]) && changed[0] > 1) {
    return right[changed[0]] === 'them'
      ? '“it” reemplaza a una sola cosa; aquí son varias, por eso decimos “them”.'
      : '“them” reemplaza a varias cosas; aquí es una sola, por eso decimos “it”.';
  }
  return '';
}

function grammarChoiceContrast(correct: string, wrong: string): string {
  const expected = normalized(correct);
  const selected = normalized(wrong);
  const past = pastTenseContrast(expected, selected);
  if (past) return past;
  // A2 1.7 (2026-12-03): What is she like? (¿Cómo es?) against What does she like? (¿Qué le gusta?).
  const description = /^what (is|was) (he|she|it|they|your \w+|\w+) like$/;
  const likes = /^what (does|do|did) (he|she|it|they|your \w+|\w+) like$/;
  const [asksWhatLike, asksLikes] = [description.exec(expected.replace(/\?$/, '')), likes.exec(selected.replace(/\?$/, ''))];
  if (asksWhatLike && asksLikes) {
    return `“${correct}” pregunta cómo es una persona (¿Cómo ${asksWhatLike[1] === 'was' ? 'era' : 'es'}?); “${wrong}” pregunta qué le gusta.`;
  }
  // A yes/no question answered both ways: only the short answer changes.
  const answer = /^(.+\?)\s*(yes|no),/;
  const [expectedAnswer, selectedAnswer] = [answer.exec(expected), answer.exec(selected)];
  if (expectedAnswer && selectedAnswer && expectedAnswer[1] === selectedAnswer[1] && expectedAnswer[2] !== selectedAnswer[2]) {
    return expectedAnswer[2] === 'yes'
      ? `Tu opción responde “No”; aquí la respuesta es sí, por eso decimos “${correct.split(/\?\s*/)[1]}”.`
      : `Tu opción responde “Yes”; aquí la respuesta es no, por eso decimos “${correct.split(/\?\s*/)[1]}”.`;
  }
  // Two different Do you ...? exchanges ("Do you work? No, I do not." against "Do you eat breakfast? Yes, I do.").
  // A No answer is true of many pictures, so name the question that was asked; a Yes answer names both actions.
  const doExchange = /^do you .+\?\s*(?:yes, i do|no, i do not)$/;
  if (expectedAnswer && selectedAnswer && expectedAnswer[1] !== selectedAnswer[1]
      && doExchange.test(expected) && doExchange.test(selected)) {
    const [rightQuestion, wrongQuestion] = [`${correct.split('?')[0]}?`, `${wrong.split('?')[0]}?`];
    if (expectedAnswer[2] === 'no') {
      return `Aquí la pregunta es “${rightQuestion}” y la respuesta es no; tu opción responde otra pregunta: “${wrongQuestion}”.`;
    }
    const [rightPart, wrongPart] = contrast(rightQuestion, wrongQuestion).map(part => part.replace(/[?.!,]/g, '').split(' ').filter(Boolean));
    const [rightPhrase, wrongPhrase] = [firstTaughtPhrase(rightPart), firstTaughtPhrase(wrongPart)];
    if (rightPhrase && wrongPhrase && phraseMeaning(rightPhrase) !== phraseMeaning(wrongPhrase)) {
      return `Tu opción pregunta por “${wrongPhrase}” (${phraseMeaning(wrongPhrase)}); aquí la pregunta es por “${rightPhrase}” (${phraseMeaning(rightPhrase)}).`;
    }
  }
  // A short answer on its own (Yes, I do. / No, I do not.): only yes or no changes.
  const shortAnswer = /^(yes|no),\s(?:i|you|he|she|it|we|they)\s(?:do|am|is|are)(?:\snot)?$/;
  const [expectedShort, selectedShort] = [shortAnswer.exec(expected), shortAnswer.exec(selected)];
  if (expectedShort && selectedShort && expectedShort[1] !== selectedShort[1]) {
    return expectedShort[1] === 'yes'
      ? `Tu opción responde “No”; aquí la respuesta es sí, por eso decimos “${correct}”.`
      : `Tu opción responde “Yes”; aquí la respuesta es no, por eso decimos “${correct}”.`;
  }
  if (expected === 'it is a book' && selected === 'he is a book') {
    return '“He” se usa para personas; la imagen muestra un libro, por eso usamos “It”.';
  }
  if (expected === 'it is a book' && selected === 'they are a book') {
    return '“They” se refiere a varios; la imagen muestra un solo libro, por eso usamos “It”.';
  }
  if (/^first,/.test(expected) && /^then,/.test(selected)) {
    return '“Then” marca lo que pasa después; aquí es la primera acción, por eso usamos “First”.';
  }
  if (/^then,/.test(expected) && /^first,/.test(selected)) {
    return '“First” marca el inicio; aquí la acción viene después, por eso usamos “Then”.';
  }
  // These/those extend this/that: the first word says one or several, near or far.
  const demonstratives: Record<string, [string, boolean]> = {
    this: ['una sola cosa', true], that: ['una sola cosa', false],
    these: ['varias cosas', true], those: ['varias cosas', false],
  };
  const [expectedFirst, selectedFirst] = [expected.split(' ')[0], selected.split(' ')[0]];
  if (demonstratives[expectedFirst] && demonstratives[selectedFirst] && expectedFirst !== selectedFirst
      && [expectedFirst, selectedFirst].some(word => word === 'these' || word === 'those')) {
    const [rightAmount, rightNear] = demonstratives[expectedFirst];
    const [wrongAmount, wrongNear] = demonstratives[selectedFirst];
    const place = (near: boolean) => (near ? 'cerca' : 'lejos');
    if (rightAmount === wrongAmount) {
      return `“${selectedFirst}” señala ${wrongAmount} ${place(wrongNear)}; aquí están ${place(rightNear)}, por eso usamos “${expectedFirst}”.`;
    }
    if (rightNear === wrongNear) {
      return `“${selectedFirst}” es para ${wrongAmount}; aquí hay ${rightAmount}, por eso usamos “${expectedFirst}”.`;
    }
    return `“${expectedFirst}” señala ${rightAmount} ${place(rightNear)}; “${selectedFirst}”, ${wrongAmount} ${place(wrongNear)}.`;
  }
  const [right, mistake] = contrast(correct, wrong);
  if (['this', 'that'].includes(right) && ['this', 'that'].includes(mistake)) {
    return `“${mistake}” señala algo ${mistake === 'this' ? 'cercano' : 'lejano'}; aquí está ${right === 'this' ? 'cerca' : 'lejos'}, por eso usamos “${right}”.`;
  }
  if (['am', 'is', 'are'].includes(right) && ['am', 'is', 'are'].includes(mistake)) {
    const subject = /\b(i|you|he|she|it|we|they|there)\s+(?:am|is|are)\b/i.exec(correct)?.[1] || '';
    if (subject.toLowerCase() === 'there') {
      return right === 'are'
        ? '“There is” usa “is” para una cosa (singular); “There are” usa “are” para varias (plural). Aquí hay más de una.'
        : '“There are” usa “are” para varias cosas (plural); “There is” usa “is” para una (singular). Aquí hay una sola.';
    }
    if (subject.toLowerCase() === 'you') return 'Con “you” usamos “are”, tanto para una persona (tú) como para varias (ustedes).';
    if (subject) return `Con “${subject}” usamos “${right}”, no “${mistake}”.`;
  }
  if (['have', 'has'].includes(right) && ['have', 'has'].includes(mistake)) {
    const subject = /\b(i|you|he|she|it|we|they)\s+(?:have|has)\b/i.exec(correct)?.[1] || '';
    if (subject) return `Con “${subject}” usamos “${right}”, no “${mistake}”.`;
  }
  if (['can', 'cannot'].includes(right) && ['can', 'cannot'].includes(mistake)) {
    return `“${mistake}” significa “${mistake === 'can' ? 'puede' : 'no puede'}”; aquí ${right === 'can' ? 'sí puede' : 'no puede'}, por eso usamos “${right}”.`;
  }
  if ((right === 'do not' && !mistake) || (mistake === 'do not' && !right)) {
    return /\blike\b/i.test(correct)
      ? (right ? 'Tu opción afirma que le gusta; “do not” indica que no le gusta.' : 'Tu opción dice que no le gusta; aquí sí le gusta.')
      : (right ? 'Tu opción afirma la acción; “do not” indica que no la hace.' : 'Tu opción niega la acción con “do not”; aquí sí la hace.');
  }
  if (right === 'not' && !mistake) return 'Tu opción lo afirma; “not” hace la frase negativa.';
  if (mistake === 'not' && !right) return 'Tu opción es negativa por “not”; aquí usamos la frase afirmativa.';
  if (/^(want|wants|need|needs|go|goes|work|works)$/.test(right) && /^(want|wants|need|needs|go|goes|work|works)$/.test(mistake)) {
    if (right.replace(/(?:es|s)$/, '') === mistake.replace(/(?:es|s)$/, '')) {
      const subject = /\b(i|you|he|she|it|we|they)\s+(?:can\s+)?(?:want|wants|need|needs|go|goes|work|works)\b/i.exec(correct)?.[1] || '';
      if (/\bcan\b/i.test(correct)) return `Después de “can” va “${right}”, sin -s; “${mistake}” no va aquí.`;
      if (subject) return `Con “${subject}” usamos “${right}”, no “${mistake}”.`;
    }
  }
  if (right === 'we' && mistake === 'they') return '“They” excluye a quien habla; “We” lo incluye.';
  if (right === 'we' && mistake === 'you') return '“You” habla de la otra persona; “We” incluye a quien habla.';
  if (/^(in|on|under|next to|near|far from)$/.test(right) && /^(in|on|under|next to|near|far from)$/.test(mistake)) {
    const wanted = meaning(right);
    const chosen = meaning(mistake);
    if (wanted && chosen && wanted !== chosen) return `“${mistake}” significa ${chosen}; aquí el objeto está ${wanted}, por eso usamos “${right}”.`;
  }
  return '';
}

function pronounChoiceHint(correct: string, wrong: string, card: LessonCard): string {
  const expected = PERSON_PRONOUNS[normalized(correct)];
  const selected = PERSON_PRONOUNS[normalized(wrong)];
  if (!expected || !selected || expected === selected) return '';
  if (normalized(correct) === 'they') {
    // This reviewed image shows the two children introduced on the preceding card.
    const isReviewedPair = card.prompt_image_url === '/lesson-assets/they_boy_girl.webp';
    const scope = isReviewedPair && normalized(wrong) === 'he' ? 'solo del niño'
      : isReviewedPair && normalized(wrong) === 'she' ? 'solo de la niña' : selected.scope;
    const group = isReviewedPair ? 'dos niños' : 'dos o más personas';
    return `“${wrong}” habla ${scope}. Aquí aparecen ${group}, por eso usamos “${correct}” (“${expected.meaning}”).`;
  }
  return `“${wrong}” habla ${selected.scope}. Aquí hablamos ${expected.scope}, por eso usamos “${correct}” (“${expected.meaning}”).`;
}

/** Taught multi-word phrases whose alternatives have a different word count. */
const PHRASE_MEANINGS: Record<string, string> = {
  'in the morning': 'en la mañana', 'in the afternoon': 'en la tarde', 'in the evening': 'al final de la tarde o al comienzo de la noche', 'at night': 'en la noche',
  'wake up': 'despertarme', 'wash my face': 'lavarme la cara', 'brush my teeth': 'lavarme los dientes',
  'get dressed': 'vestirme', 'eat breakfast': 'desayunar', 'go to school': 'ir a la escuela',
  'go to work': 'ir al trabajo', 'come home': 'regresar a casa', 'study english': 'estudiar inglés',
  'on the left': 'a la izquierda', 'on the right': 'a la derecha',
  'far from the park': 'lejos del parque', 'next to the store': 'al lado de la tienda',
  sleep: 'dormir', 'a pear': 'una pera', grapes: 'uvas', 'a strawberry': 'una fresa',
  'watch tv': 'ver televisión',
  // A1+ 4.5 (2026-11-20): the he/she form of the morning routine (Luis brushes his teeth.).
  'wakes up': 'se despierta', 'gets dressed': 'se viste', 'brushes his teeth': 'se lava los dientes',
  'brushes her teeth': 'se lava los dientes', 'washes his face': 'se lava la cara', 'washes her face': 'se lava la cara',
  // A1+ 4.9 (2026-11-20): Luis watched TV on Sunday.
  'watched tv': 'vio la tele',
  // A1+ 5.10 (2026-11-20): the seller's and the waiter's questions, heard against each other.
  'anything else': 'algo más', 'what would you like': 'qué le gustaría',
  'would you like some tea': 'quieres un poco de té', 'how much are the apples': 'cuánto cuestan las manzanas',
};

function phraseMeaning(text: string) {
  return PHRASE_MEANINGS[normalized(text)] || meaning(text);
}

// A transport particle belongs to its verb: "get on" does not mean "on top".
// Only explain this contrast when the rest of the two sentences is identical.
function transportActionContrast(correct: string, wrong: string, source: string): string {
  const action = /\bget (?:out of|on|off|in)\b/;
  const clean = (text: string) => normalized(text).replace(/[?.!,]/g, '');
  const right = clean(correct), mistake = clean(wrong);
  const expected = action.exec(right)?.[0], selected = action.exec(mistake)?.[0];
  if (!expected || !selected || expected === selected
      || right.replace(action, '') !== mistake.replace(action, '')) return '';
  return `“${selected}” significa ${meaning(selected)}; ${source} pide “${expected}” (${meaning(expected)}).`;
}

function wordChoiceContrast(correct: string, wrong: string, isAudioChoice: boolean): string {
  if (!correct || !wrong || normalized(correct) === normalized(wrong)) return '';
  const transport = transportActionContrast(correct, wrong, isAudioChoice ? 'lo escuchado' : 'la imagen');
  if (transport) return transport;
  const timeNotation = /\b([ap])\.?m\.?$/i;
  const rightPeriod = timeNotation.exec(correct)?.[1].toLowerCase();
  const wrongPeriod = timeNotation.exec(wrong)?.[1].toLowerCase();
  if (rightPeriod && wrongPeriod && rightPeriod !== wrongPeriod) {
    const expected = rightPeriod === 'a' ? 'antes del mediodía' : 'después del mediodía';
    const selected = wrongPeriod === 'a' ? 'antes del mediodía' : 'después del mediodía';
    return `“${wrongPeriod}.m.” indica ${selected}; ${isAudioChoice ? 'escuchaste' : 'la imagen muestra'} una hora ${expected}, indicada con “${rightPeriod}.m.”.`;
  }
  // A1+ 3.10 (2026-11-20): after "hair is", long and short describe the hair (largo, corto), not a person's height.
  const aboutHair = /\bhair is\b/i.test(correct) && /\bhair is\b/i.test(wrong);
  // Only when on or off ends the sentence (The TV is off.), never a place (It is on the table.).
  const switchedEnd = /\b(?:is|are|it's) (?:on|off)[.!?]*$/i;
  const aboutSwitch = switchedEnd.test(correct.trim()) && switchedEnd.test(wrong.trim());
  const meaning = (word: string) => aboutHair && HAIR_LENGTH[word] ? HAIR_LENGTH[word]
    : aboutSwitch && SWITCH_STATE[word] ? SWITCH_STATE[word] : wordMeaning(word);
  const correctWords = normalized(correct).replace(/[?.!,]/g, '').split(/\s+/);
  const wrongWords = normalized(wrong).replace(/[?.!,]/g, '').split(/\s+/);
  while (correctWords.length && wrongWords.length && correctWords[0] === wrongWords[0]) {
    correctWords.shift(); wrongWords.shift();
  }
  const sharedEnding: string[] = [];
  while (correctWords.length && wrongWords.length && correctWords[correctWords.length - 1] === wrongWords[wrongWords.length - 1]) {
    sharedEnding.unshift(correctWords.pop() as string); wrongWords.pop();
  }
  if (!correctWords.length || !wrongWords.length) return '';
  if (correctWords.length !== wrongWords.length) {
    // The alternatives differ by a whole phrase, such as "in the morning" against "at night".
    const expectedPhrase = correctWords.join(' ');
    const selectedPhrase = wrongWords.join(' ');
    const expectedPhraseMeaning = phraseMeaning(expectedPhrase);
    const selectedPhraseMeaning = phraseMeaning(selectedPhrase);
    if (!expectedPhraseMeaning || !selectedPhraseMeaning || expectedPhraseMeaning === selectedPhraseMeaning) return '';
    const source = isAudioChoice ? 'la frase escuchada' : 'la imagen';
    return `“${selectedPhrase}” significa ${selectedPhraseMeaning}; ${source} corresponde a “${expectedPhrase}” (${expectedPhraseMeaning}).`;
  }
  const changes = correctWords.flatMap((word, index) => word === wrongWords[index] ? [] : [[word, wrongWords[index]]]);
  if (!changes.length) return '';
  const grammatical = new Set(['am', 'is', 'are', 'a', 'an', 'the', 'he', 'she', 'they', 'it', 'i', 'you', 'we', 'not']);
  let [expected, selected] = changes.find(([right, mistake]) => !grammatical.has(right) && !grammatical.has(mistake) && meaning(right) && meaning(mistake)) || changes[0];
  // A two-word name such as "living room" against "dining room" differs only in its first word; name the whole room.
  if (changes.length === 1 && sharedEnding.length && (!meaning(expected) || !meaning(selected))
      && meaning(`${expected} ${sharedEnding[0]}`) && meaning(`${selected} ${sharedEnding[0]}`)) {
    [expected, selected] = [`${expected} ${sharedEnding[0]}`, `${selected} ${sharedEnding[0]}`];
  }
  const expectedMeaning = meaning(expected);
  const selectedMeaning = meaning(selected);
  if (new Set([expected, selected]).size === 2 && [expected, selected].every(word => ['our', 'their'].includes(word))) {
    const ownership = expected === 'our' ? 'incluye a quien habla' : 'se refiere a otro grupo, sin incluir a quien habla';
    return `“${selected}” cambia de dueño: “${expected}” ${ownership}.`;
  }
  if (!expectedMeaning || !selectedMeaning || expectedMeaning === selectedMeaning) return '';
  const evidence = isAudioChoice ? 'La frase escuchada' : 'La imagen';
  return `“${selected}” significa ${selectedMeaning}; ${evidence.toLowerCase()} corresponde a “${expected}” (${expectedMeaning}).`;
}

/** Option IDs on caption-free image banks are authored semantic concepts, not media paths. */
function imageOptionConcept(id: string): string {
  // Engine-authored IDs end in their slide ("mexico-r1"); the concept is the words before it.
  const semantic = id.replace(/-\d+$/, '').replace(/-[a-z]\d+$/, '');
  const clock = /^clock(\d+)$/.exec(semantic);
  if (clock) return `clock ${clock[1]}`;
  if (/^n\d+$/.test(semantic)) {
    const numbers = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
      'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
      'eighteen', 'nineteen', 'twenty'];
    return numbers[Number(semantic.slice(1))] || '';
  }
  return semantic.replace(/-/g, ' ');
}

/** The first taught phrase in a run of words, preferring the longest phrase at each start.
 * Content words come first: a phrase that starts with a pronoun, article or be-form is only
 * used when the run has no other taught phrase. */
function firstTaughtPhrase(words: string[]): string {
  const functionWords = new Set(['a', 'an', 'the', 'is', 'am', 'are', 'do', 'yes', 'no', 'this', 'that', 'these', 'those',
    'it', 'i', 'you', 'we', 'they', 'he', 'she',
    // 2026-12-01: "first" gained a gloss for the first floor; in a routine step ("First, I wake up") the action explains the step.
    'first']);
  for (const contentFirst of [true, false]) {
    for (let start = 0; start < words.length; start += 1) {
      if (contentFirst && functionWords.has(words[start])) continue;
      for (let end = words.length; end > start; end -= 1) {
        const phrase = words.slice(start, end).join(' ');
        if (phrase && phraseMeaning(phrase)) return phrase;
      }
    }
  }
  return '';
}

/** Last resort for two sentences that differ by more than a word ("Do you wake up every day?"
 * against "Do you eat breakfast?", or "Do you go to work?" against "Do you work?"). It runs only
 * where every other explanation would fall back to a generic answer, so it never replaces one. */
function phraseChoiceContrast(correct: string, wrong: string, isAudioChoice: boolean): string {
  const [right, mistake] = contrast(correct, wrong).map(part => part.replace(/[?.!,]/g, '').split(' ').filter(Boolean));
  const ending = normalized(correct).replace(/[?.!,]/g, '').split(/\s+/).slice(-1);
  // One option only adds words to a taught phrase: compare the whole phrases.
  const [rightPhrase, wrongPhrase] = !right.length || !mistake.length
    ? [[...right, ...ending].join(' '), [...mistake, ...ending].join(' ')]
    : [firstTaughtPhrase(right), firstTaughtPhrase(mistake)];
  if (!rightPhrase || !wrongPhrase || !phraseMeaning(rightPhrase) || !phraseMeaning(wrongPhrase)
      || phraseMeaning(rightPhrase) === phraseMeaning(wrongPhrase)) return '';
  const source = isAudioChoice ? 'la frase escuchada' : 'la imagen';
  return `“${wrongPhrase}” significa ${phraseMeaning(wrongPhrase)}; ${source} corresponde a “${rightPhrase}” (${phraseMeaning(rightPhrase)}).`;
}

function imageChoiceContrast(card: LessonCard, correctId: string, wrongId: string): string {
  let correct = imageOptionConcept(correctId);
  let wrong = imageOptionConcept(wrongId);
  if (/\b[ap]m$/.test(correct) && /\b[ap]m$/.test(wrong) && correct.slice(-2) !== wrong.slice(-2)) {
    return wordChoiceContrast(correct, wrong, /listen/i.test(card.stage));
  }
  // A yes/no exchange ("do you work no i do not") is told apart by its question: the short answer is not in the picture.
  const exchange = /^(.+?) (?:yes|no) (?:i|he|she|it|we|they|you) (?:am|is|are|do)(?: not)?$/;
  const [correctExchange, wrongExchange] = [exchange.exec(correct), exchange.exec(wrong)];
  if (correctExchange && wrongExchange && correctExchange[1] !== wrongExchange[1]) {
    [correct, wrong] = [correctExchange[1], wrongExchange[1]];
  }
  if (!correct || !wrong || correct === wrong) return '';
  const transport = transportActionContrast(correct, wrong, /listen/i.test(card.stage) ? 'lo escuchado' : 'la frase');
  if (transport) return transport;
  const expectedSteps = correct.split(' then ');
  const wrongSteps = wrong.split(' then ');
  if (expectedSteps.length === 2 && wrongSteps.length === 2
      && expectedSteps[0] === wrongSteps[1] && expectedSteps[1] === wrongSteps[0]) {
    const first = phraseMeaning(expectedSteps[0]);
    const next = phraseMeaning(expectedSteps[1]);
    if (first && next) return `La frase pide primero ${first} y después ${next}; elegiste la secuencia inversa.`;
  }
  if (IMAGE_CHOICE_MEANINGS[correct] && IMAGE_CHOICE_MEANINGS[wrong]) {
    const cue = /listen/i.test(card.stage) ? 'la frase escuchada' : 'la frase';
    return `Elegiste “${IMAGE_CHOICE_MEANINGS[wrong]}”; ${cue} pide “${IMAGE_CHOICE_MEANINGS[correct]}”.`;
  }
  // A greeting is explained whole: its first word alone ("good" in "good morning") would mislead
  // (2026-11-18, when good gained a meaning).
  if (WHOLE_PHRASES.has(correct) && MEANINGS[correct] && MEANINGS[wrong] && MEANINGS[correct] !== MEANINGS[wrong]) {
    const cue = /listen/i.test(card.stage) ? 'la frase escuchada' : 'la frase';
    return `La imagen elegida muestra “${wrong}” (${MEANINGS[wrong]}); ${cue} pide “${correct}” (${MEANINGS[correct]}).`;
  }
  const expected = correct.split(' ');
  const selected = wrong.split(' ');
  // "watch" is a thing (a watch, A1+ 2.3) but in "watch tv" it is the verb, which the word "tv" explains;
  // "office" (A1+ 2.1) stays part of A1's "post office", which is explained whole below.
  const known = (words: string[], word: string) => {
    if (word === 'watch' && words.includes('tv')) return '';
    if (word === 'office' && words[words.indexOf(word) - 1] === 'post') return '';
    if (HAIR_LENGTH[word] && words.includes('hair')) return HAIR_LENGTH[word];
    if (SWITCH_STATE[word] && words.indexOf(word) === words.length - 1 && words[words.length - 2] === 'is') return SWITCH_STATE[word];
    return meaning(word);
  };
  const difference = expected.find((word, index) => word !== selected[index] && known(expected, word) && known(selected, selected[index] || ''));
  const wrongDifference = selected[expected.indexOf(difference || '')];
  const extraExpected = expected.find(word => !selected.includes(word) && known(expected, word));
  const extraWrong = selected.find(word => !expected.includes(word) && known(selected, word));
  const evidenceWord = difference && wrongDifference ? difference : extraExpected;
  const mistakenWord = difference && wrongDifference ? wrongDifference : extraWrong;
  if (evidenceWord && mistakenWord && known(selected, mistakenWord)) {
    const answer = /listen/i.test(card.stage) ? 'La frase escuchada' : 'La frase';
    return `La imagen elegida muestra “${mistakenWord}” (${known(selected, mistakenWord)}); ${answer.toLowerCase()} pide “${evidenceWord}” (${known(expected, evidenceWord)}).`;
  }
  // A two-word place such as "living room" against "dining room" differs only in its first word.
  const split = expected.findIndex((word, index) => word !== selected[index]);
  if (split >= 0 && expected[split + 1] && expected[split + 1] === selected[split + 1]) {
    const [rightName, wrongName] = [`${expected[split]} ${expected[split + 1]}`, `${selected[split]} ${selected[split + 1]}`];
    if (meaning(rightName) && meaning(wrongName) && meaning(rightName) !== meaning(wrongName)) {
      const answer = /listen/i.test(card.stage) ? 'la frase escuchada' : 'la frase';
      return `La imagen elegida muestra “${wrongName}” (${meaning(wrongName)}); ${answer} pide “${rightName}” (${meaning(rightName)}).`;
    }
  }
  const wrongMeaning = meaning(wrong);
  const correctMeaning = meaning(correct);
  if (wrongMeaning && correctMeaning && wrongMeaning !== correctMeaning) {
    return `La imagen elegida muestra ${wrongMeaning}; la frase pide ${correctMeaning}.`;
  }
  // The pictures differ by a whole phrase, as in "from Mexico" against "from the United States".
  const [rightPhrase, wrongPhrase] = contrast(correct, wrong);
  const [rightPhraseMeaning, wrongPhraseMeaning] = [phraseMeaning(rightPhrase), phraseMeaning(wrongPhrase)];
  if (rightPhrase && wrongPhrase && rightPhraseMeaning && wrongPhraseMeaning && rightPhraseMeaning !== wrongPhraseMeaning) {
    return `La imagen elegida muestra “${wrongPhrase}” (${wrongPhraseMeaning}); la frase pide “${rightPhrase}” (${rightPhraseMeaning}).`;
  }
  return '';
}

/** Teach the first mistaken slot, or the meaning that distinguishes the choices.
 * Prompt audio may be a question or contain blanks; it is never the answer source.
 */
/**
 * Mistake help for a pair with no hand-written explanations (user decision
 * 2026-11-28): the correct answer, with its translation in the help language.
 */
export function fallbackMistakeHint(card: LessonCard, lang: UiLanguage): string {
  const ids = card.correct_option_ids?.length ? card.correct_option_ids : [card.correct_option_id];
  const labels = ids.map(id => card.options.find(option => option.id === id)?.label || '').filter(Boolean);
  const answer = (isOrderedCompletion(card) ? labels.join(' ') : labels[0]) || card.answer_audio_text || card.audio_text || '';
  const meaning = !/_{2,}|\[(blank|pausa)\]/i.test(card.spanish_translation || '')
    ? (card.spanish_translation || '').trim().replace(/[.]+$/, '') : '';
  if (!answer) return '';
  return meaning
    ? ui(lang, 'La respuesta es “{answer}”: {meaning}.', { answer, meaning })
    : ui(lang, 'La respuesta es “{answer}”.', { answer });
}

export function lessonMistakeHint(card: LessonCard, selected?: string | string[] | null, helpLanguage?: UiLanguage | null): string {
  if (!hasWrittenMistakeHelp(card, helpLanguage)) return fallbackMistakeHint(card, helpLanguage ?? 'en');
  const ids = card.correct_option_ids?.length ? card.correct_option_ids : [card.correct_option_id];
  const selectedIds = Array.isArray(selected) ? selected : selected ? [selected] : [];
  if (isOrderedCompletion(card)) return constructionMistakeHint(card, selectedIds);
  // German cards never fall through to the English/Spanish meaning rules below.
  if (card.target_language === 'de') return germanChoiceHint(card, selectedIds[0]);
  if (card.target_language === 'es') return spanishChoiceHint(card, selectedIds[0]);
  if (card.target_language === 'pt') return portugueseChoiceHint(card, selectedIds[0]);
  if (card.target_language === 'fr') return frenchChoiceHint(card, selectedIds[0]);
  const slot = Math.max(0, ids.findIndex((id, index) => selectedIds[index] !== id));
  const labels = ids.map((id) => card.options.find((option) => option.id === id)?.label || '');
  const correctOption = card.options.find((option) => option.id === ids[slot]);
  const wrongOption = card.options.find((option) => option.id === selectedIds[slot]);
  let blank = 0;
  const prompt = card.prompt.replace(/\[blank\]|\{blank\}/gi, '___');
  const completed = prompt.replace(/_{2,}/g, () => labels[blank++] || '');
  const isCompletion = /_{2,}/.test(prompt);
  const label = correctOption?.label || '';
  const contextualAudio = label && normalized(card.audio_text).split(/\s+/).includes(normalized(label))
    ? card.audio_text : '';
  const target = card.answer_audio_text || (isCompletion ? completed : contextualAudio || label) || card.audio_text || card.prompt;
  const correct = labels[slot] || target;
  const wrong = wrongOption?.label || '';
  const ordinaryChoice = !card.mission_game || card.mission_game.kind === 'conversation-decision';
  if (!isCompletion && ordinaryChoice && correctOption && wrongOption) {
    const relationHint = relationalChoiceHint(card, correctOption, wrongOption);
    if (relationHint && relationHint.length <= 140) return relationHint;
  }
  if (!correctOption?.label && !wrongOption?.label && correctOption?.image_url && wrongOption?.image_url) {
    const imageHint = imageChoiceContrast(card, correctOption.id, wrongOption.id);
    if (imageHint) return imageHint;
  }
  if (!isCompletion) {
    if (/^me (too|neither)$/.test(normalized(correct)) && /^me (too|neither)$/.test(normalized(wrong))) {
      return normalized(correct) === 'me neither'
        ? 'La primera persona dice que no le gusta. “Me neither” significa yo tampoco; “Me too” responde a una afirmación positiva.'
        : 'La primera persona dice que sí le gusta. “Me too” significa yo también; “Me neither” responde a una afirmación negativa.';
    }
    if (/^(a |one )?dollars?$/.test(normalized(correct)) && /^(a |one )?dollars?$/.test(normalized(wrong))) {
      return /\bdollars$/.test(normalized(correct))
        ? 'Hay varios dólares: usamos “dollars”, con -s. “A dollar” nombra un solo dólar.'
        : 'Hay un solo dólar: decimos “a dollar”. “Dollars”, con -s, se usa para varios.';
    }
    const pronounHint = pronounChoiceHint(correct, wrong, card);
    if (pronounHint) return pronounHint;
    if (ordinaryChoice && wrong) {
      if (card.stage === 'Recognize' && normalized(card.prompt).startsWith('who ') && wrongOption) {
        const expectedIdentity = IDENTITY_CHOICE_LABELS[ids[slot]];
        const chosenIdentity = IDENTITY_CHOICE_LABELS[wrongOption.id];
        if (expectedIdentity && chosenIdentity) return `La imagen muestra ${expectedIdentity}, no ${chosenIdentity}.`;
      }
      if (/^(?:one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:red|blue|green|yellow|black|white)\s+/i.test(correct)
          && normalized(correct).split(' ').sort().join(' ') === normalized(wrong).split(' ').sort().join(' ') && correct !== wrong) {
        return `El orden es “${correct}”: primero la cantidad, luego el color y al final el objeto.`;
      }
      const grammarContrast = grammarChoiceContrast(correct, wrong);
      if (grammarContrast) return grammarContrast;
      const preciseContrast = wordChoiceContrast(correct, wrong, /listen/i.test(card.stage));
      if (preciseContrast) return preciseContrast;
      const sentenceContrast = sentenceChoiceContrast(card, correct, wrong);
      if (sentenceContrast) return sentenceContrast;
    }
  }
  const [difference, wrongDifference] = contrast(correct, wrong);
  const focus = normalized(isCompletion ? correct : difference || correct);
  const before = isCompletion ? prompt.split(/_{2,}/)[slot] : target.slice(0, normalized(target).indexOf(focus));

  const after = isCompletion ? prompt.split(/_{2,}/)[slot + 1]?.split(/[.!?]/)[0] || '' : '';
  const clause = isCompletion
    ? `${before.replace(/^.*[.!?]\s*/, '')}${correct}${after}`.trim()
    : target;
  const inContext = (explanation: string) => `En “${clause.replace(/[.!?]+$/, '')}”: ${explanation}`;

  if (!ordinaryChoice && card.mission_game?.instruction_es?.trim()) {
    const nextStop = /\bnext stop is (?:the )?([a-z ]+?)(?:[.!?]|$)/i.exec(correct)?.[1];
    if (nextStop && meaning(nextStop)) {
      return `“Next stop” indica la próxima parada: “${nextStop}” significa ${meaning(nextStop)}. Busca esa parada en la ruta.`;
    }
    return `${card.mission_game.instruction_es.trim()} Aquí corresponde “${correct}”.`;
  }

  if (/^(a|an)$/.test(focus)) {
    const next = target.match(/\b(?:a|an)\s+(\w+)/i)?.[1] || '';
    return `La respuesta es “${focus} ${next}”: “${next}” empieza con sonido ${focus === 'an' ? 'de vocal' : 'de consonante'}, por eso usamos “${focus}” y no “${focus === 'an' ? 'a' : 'an'}”.`;
  }
  if (/^(am|is|are)$/.test(focus)) {
    let subject = normalized(before).replace(/^.*[.!?]\s*/, '').trim();
    if (/^(who|what|where|how old)$/.test(subject)) {
      subject = normalized(target).match(/(?:who|what|where|how old)\s+(?:am|is|are)\s+([^?.!]+)/)?.[1]?.replace(/\s+from$/, '') || subject;
    }
    if (subject === 'there') {
      return inContext(`“There ${focus}” significa “hay”; usamos “${focus}” porque hablamos de ${focus === 'is' ? 'una sola cosa' : 'varias cosas'}.`);
    }
    const key = /\b(he|she|it|i|you|we|they)\b/.exec(subject)?.[1] || subject;
    const label = SUBJECT_LABELS[key] || PLURAL_SUBJECT_LABELS[key] || `“${key || target}”`;
    if (focus === 'am') return inContext('Con “I” (yo) usamos “am”, que aquí expresa soy o estoy.');
    if (key === 'you') return inContext('Con “you” (tú o ustedes) usamos “are”, incluso al hablar con una sola persona.');
    if (key === 'we') return inContext('“We” significa nosotros o nosotras; por eso usamos “are”.');
    return inContext(`${label} es ${focus === 'is' ? 'singular' : 'plural'}; usamos “${focus}”.`);
  }
  if (/^(he|she|it|they|i|you|we|they are)$/.test(focus)) {
    const rules: Record<string, string> = {
      he: '“He” (él) reemplaza al hombre o niño del que hablamos.',
      she: '“She” (ella) reemplaza a la mujer o niña de la que hablamos.',
      it: '“It” se refiere aquí a una sola cosa; “he” y “she” se usan para personas.',
      they: '“They” se refiere a varias personas, animales o cosas; aquí hablamos del grupo.',
      'they are': '“They” se refiere al grupo completo.',
      i: '“I” significa yo: la persona habla de sí misma.',
      you: '“You” significa tú o ustedes: hablamos con esa persona o grupo.',
      we: '“We” significa nosotros o nosotras: incluye a quien habla.',
    };
    return inContext(rules[focus]);
  }
  if (/^(my|your|his|her)$/.test(focus)) {
    const owner = { my: 'de quien habla (mi)', your: 'de la persona a quien hablamos (tu)', his: 'de él (su)', her: 'de ella (su)' }[focus];
    return inContext(`“${focus}” indica que el nombre u objeto es ${owner}.`);
  }
  if (/^(have|has)$/.test(focus)) return inContext(`usamos “${focus}” con “${before.trim()}”; ${focus === 'has' ? 'he/she/it lleva “has”' : 'I/you/we/they lleva “have”'}.`);
  if (/^(not|do not|do not like|cannot|can)$/.test(focus)) {
    if (focus === 'not' && /\bdo\s*$/i.test(before)) return inContext(/\blike\b/i.test(after)
      ? '“not” va entre “do” y “like” para negar la preferencia.'
      : '“do not” niega la acción; después va el verbo sin cambiar.');
    if (focus === 'not') return inContext(/\b(?:am|is|are)\s+not\s+\w+ing\b/i.test(clause)
      ? '“Not” indica que la acción no está ocurriendo; va después de “am”, “is” o “are”.'
      : '“Not” niega lo que se afirma; aquí va después de “am”, “is” o “are”.');
    if (focus === 'can' || focus === 'cannot') return inContext(`“${focus}” significa “${focus === 'can' ? 'puede' : 'no puede'}”; después va el verbo sin cambiar.`);
    return inContext('“Do not like” significa “no me gusta”: “do not” niega la preferencia.');
  }
  if (focus === 'in' && /\bin the (morning|afternoon|evening)\b/i.test(target)) return inContext('usamos “in” para las partes del día como “the morning” (la mañana).');
  if (focus === 'on' && /\bon (monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(target)) return inContext('usamos “on” antes de los días de la semana; “on Monday” significa “el lunes”.');
  if (/^(dollar|dollars)$/.test(focus)) return focus === 'dollar'
    ? 'Con “one” usamos “dollar” en singular: un dólar. Para más de uno, usamos “dollars”.'
    : 'Aquí hay más de un dólar, por eso usamos el plural “dollars”, con -s.';
  if (focus === 'some') return '“Some” expresa una cantidad sin contar unidades: “some water” es algo de agua; no usamos “a water” para esa cantidad.';
  if (!difference && /^(not|do not)$/.test(wrongDifference)) return `Aquí afirmamos “${correct}”; añadir “${wrongDifference}” lo niega y cambia el significado.`;
  if (/^(wants|needs|goes|want|need|go|work|works)$/.test(focus) && /^(want|need|go|work)/.test(wrongDifference)) {
    return inContext(`usamos “${focus}”: en presente, he/she/it lleva -s o -es; I/you/we/they usa la forma base.`);
  }
  const rules: Record<string, string> = {
    this: '“This” significa esto o esta cosa: se usa para algo cercano a quien habla.',
    that: '“That” significa eso o aquella cosa: se usa para algo más lejano de quien habla.',
    these: '“These” significa estos o estas: varias cosas cercanas a quien habla.',
    those: '“Those” significa esos o esas: varias cosas más lejanas de quien habla.',
    in: '“In” significa dentro de; “on” significa sobre una superficie y “under”, debajo.',
    on: '“On” significa sobre una superficie; “in” significa dentro y “under”, debajo.',
    under: '“Under” significa debajo de: el objeto está más abajo que la referencia.',
    'next to': '“Next to” significa al lado de: las dos cosas están una junto a la otra.',
    from: '“From” indica el lugar de origen: “from Mexico” significa “de México”.',
    what: '“What” pregunta qué es algo; “where” pregunta dónde está.',
    where: '“Where” pregunta dónde está algo; “what” pregunta qué es.',
    first: '“First” significa primero: introduce la acción que ocurre antes.',
    then: '“Then” significa después: introduce la acción que sigue.',
    and: '“And” significa y: une las dos personas, cosas o acciones.',
    old: 'La edad se expresa con “am/is/are” + número + “years old”. “Old” completa esa expresión.',
    much: '“How much is it?” pregunta cuánto cuesta. “Much” completa la pregunta por el precio.',
    please: '“Please” significa por favor: convierte el pedido en una petición cortés.',
    by: '“By” indica el medio de transporte: “by bus” significa en autobús.',
    at: 'Usamos “at” antes de una hora: “at eight” significa a las ocho.',
    near: '“Near” significa cerca de; “far from” significa lejos de. La distancia cambia el significado.',
    'far from': '“Far from” significa lejos de; “near” significa cerca de. La distancia cambia el significado.',
    to: /\blisten/i.test(before)
      ? '“Listen to” significa escuchar: en inglés necesitamos “to” antes de lo que escuchamos.'
      : 'Después de “want” usamos “to” antes de otro verbo: “want to listen” significa querer escuchar.',
  };
  if (rules[focus]) return inContext(rules[focus]);
  if (card.interaction_type === 'mission-word-parts') {
    return `“${labels.join('')}” se forma uniendo ${labels.map((label) => `“${label}”`).join(' + ')} en ese orden.`;
  }
  if (card.interaction_type === 'mission-sentence') {
    return `El orden es “${labels.join(' ')}”: primero de quién hablamos, luego lo que decimos de esa persona o grupo.`;
  }
  const irregularPlural: Record<string, string> = { children: 'child', babies: 'baby', feet: 'foot' };
  if (irregularPlural[focus] === wrongDifference) {
    return `“${focus}” significa ${meaning(focus)}: es el plural de “${wrongDifference}”; la opción elegida habla de uno solo.`;
  }
  const correctMeaning = meaning(focus);
  const wrongMeaning = meaning(wrongDifference);
  if (correctMeaning && wrongMeaning && wrongMeaning !== correctMeaning) {
    return `“${wrongDifference}” significa ${wrongMeaning}; aquí corresponde “${focus}” (${correctMeaning}).`;
  }
  const phraseContrast = !isCompletion && wrong ? phraseChoiceContrast(correct, wrong, /listen/i.test(card.stage)) : '';
  if (phraseContrast) return phraseContrast;
  if (correctMeaning) return `Aquí corresponde “${focus}”, que significa ${correctMeaning}.`;
  // Authored Spanish is the meaning of the target, not an invented visual cue.
  const translation = !/_{2,}|\[(blank|pausa)\]/i.test(card.spanish_translation || '') ? card.spanish_translation : meaning(target);
  return `La respuesta es “${target}”: ${(translation || meaning(correct)).replace(/[.]+$/, '')}.`;
}
