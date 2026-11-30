import type { LessonCard } from './types';

// Brazilian Portuguese course cards (target_language "pt") are for English
// speakers: their mistake explanations are English and follow Portuguese word
// order and agreement. Like the Spanish, German and English construction
// teachers, every word of a Portuguese construction must belong to a supported
// pattern; anything else is unsupported and never gets an invented rule.
// Lower-case Latin letters keep maçã, ônibus and à whole.
const WORD = /[a-zà-öø-ÿ]+/gi;
const portugueseWords = (text: string) => text.match(WORD) || [];
const key = (word: string) => word.toLowerCase();
const quote = (text: string) => `“${text}”`;
const M = 'masculine singular';
const F = 'feminine singular';
const MP = 'masculine plural';
const FP = 'feminine plural';
const isPlural = (kind: string) => kind.endsWith('plural');
const gender = (kind: string) => kind.split(' ')[0];
const wordKind = (kind: string) => (gender(kind) === 'masculine' ? 'an o word' : 'an a word');

// Articles: o/a/os/as (the) and um/uma (a) match the noun's gender and number.
const ARTICLE_KIND: Record<string, string> = { o: M, a: F, os: MP, as: FP, um: M, uma: F };
const NOUN_KIND: Record<string, string> = {};
const nouns = (kind: string, list: string) => { for (const noun of list.split(' ')) NOUN_KIND[noun] = kind; };
// Unit 1: people, family, pets. Criança and pessoa are always a words, whoever they name.
nouns(M, 'menino homem bebê irmão adulto pai avô cachorro gato pássaro coelho esposo filho amigo');
nouns(F, 'menina mulher família irmã mãe avó esposa filha amiga pessoa criança');
nouns(MP, 'bebês irmãos adultos pais avós netos amigos');
nouns(FP, 'crianças irmãs amigas pessoas');
// Unit 2: places and things; Unit 3: names, addresses, countries.
nouns(M, 'parque restaurante hospital ônibus carro livro celular número lápis caderno papel nome endereço méxico canadá');
nouns(F, 'loja casa escola rua ponte bicicleta caneta cadeira mesa mochila bolsa escrivaninha aula cor bagagem espanha');
nouns(MP, 'carros livros celulares');
nouns(FP, 'canetas cadeiras mochilas bolsas');
// Unit 4: the home, the morning, days and months.
nouns(M, 'quarto banheiro sofá computador rosto mês ano aniversário apartamento jardim chão telhado sábado domingo');
nouns(F, 'sala cozinha cama luminária porta janela roupa semana parede chave escada');
nouns(MP, 'dentes dias meses');
// Unit 5: food, drinks and money.
nouns(M, 'morango pão frango ovo arroz peixe suco leite café chá almoço jantar dólar preço queijo tomate sanduíche copo prato bolo sal açúcar');
nouns(F, 'fruta pera laranja maçã comida água carne batata sopa salada xícara garrafa');
nouns(MP, 'ovos dólares');
nouns(FP, 'laranjas maçãs uvas bebidas verduras');
// Unit 6: town, travel and directions; esquerda and direita are a words (à esquerda).
nouns(M, 'banco shopping supermercado trem táxi avião barco correio museu cinema hotel aeroporto ponto vilarejo mercado prédio mapa');
nouns(F, 'estação farmácia biblioteca esquina passagem cidade estrada esquerda direita');
// Unit 7: the body, clothes, weather, free time, nature, animals and sports.
nouns(M, 'nariz vestido chapéu tempo casaco suéter cachecol futebol dia sol rio lago mar céu porco macaco cavalo leão elefante violão time tênis esporte');
nouns(F, 'cabeça boca camisa saia jaqueta música tv chuva neve árvore montanha praia flor vaca ovelha cobra bola partida canção ajuda');
nouns(MP, 'olhos braços dedos pés sapatos shorts');
nouns(FP, 'orelhas mãos pernas calças meias luvas botas fotos');
// Names made of more than one word: the words always come in this order.
const COMPOUNDS: [string[], string, string, string][] = [
  [['animal', 'de', 'estimação'], M, 'pet', 'Portuguese says “animal of keeping”'],
  [['animais', 'de', 'estimação'], MP, 'pets', 'Portuguese says “animals of keeping”'],
  [['sala', 'de', 'aula'], F, 'classroom', 'Portuguese says “room of class”'],
  [['sala', 'de', 'jantar'], F, 'dining room', 'Portuguese says “room of dinner”'],
  [['café', 'da', 'manhã'], M, 'breakfast', '“da” is “de” + “a”: “coffee of the morning”'],
  [['ponto', 'de', 'ônibus'], M, 'bus stop', 'Portuguese says “stop of bus”'],
  [['vaso', 'sanitário'], M, 'toilet', ''],
  [['guarda', 'chuva'], M, 'umbrella', ''],
  [['fim', 'de', 'semana'], M, 'weekend', 'Portuguese says “end of week”'],
  [['dedos', 'dos', 'pés'], MP, 'toes', '“dos” is “de” + “os”: “fingers of the feet”'],
  [['estados', 'unidos'], MP, 'the United States', 'the country name is plural'],
];
// Foods and drinks you do not count: no article after a verb (Quero suco) or “um pouco de”.
const MASS = new Set('pão frango arroz peixe água suco leite café chá carne queijo sopa salada sal açúcar fruta comida ajuda'.split(' '));
const SPORTS = new Set(['futebol', 'tênis']);
const SEASONS = new Set(['primavera', 'verão', 'outono', 'inverno']);
const MONTHS = new Set('janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro'.split(' '));
const DAYS: [string[], string][] = [
  [['segunda', 'feira'], 'Monday'], [['terça', 'feira'], 'Tuesday'], [['quarta', 'feira'], 'Wednesday'],
  [['quinta', 'feira'], 'Thursday'], [['sexta', 'feira'], 'Friday'], [['sábado'], 'Saturday'], [['domingo'], 'Sunday'],
];
const PARTS_OF_DAY: Record<string, string> = { manhã: 'in the morning', tarde: 'in the afternoon', noite: 'at night' };

// Colors and sizes: -o/-a words show gender and number; the others only number.
const ADJECTIVE_KIND: Record<string, string> = {};
const ADJECTIVE_NOTE: Record<string, string> = {};
for (const stem of ['vermelh', 'amarel', 'pret', 'branc', 'rox', 'pequen', 'nov', 'usad', 'barat', 'car', 'fri']) {
  Object.assign(ADJECTIVE_KIND, { [`${stem}o`]: M, [`${stem}a`]: F, [`${stem}os`]: MP, [`${stem}as`]: FP });
}
Object.assign(ADJECTIVE_KIND, { bom: M, boa: F, ruim: 'singular' });
for (const [one, many, note] of [['azul', 'azuis', '-l becomes -is'], ['marrom', 'marrons', '-m becomes -ns'],
  ['verde', 'verdes', ''], ['grande', 'grandes', ''], ['diferente', 'diferentes', '']]) {
  ADJECTIVE_KIND[one] = 'singular';
  ADJECTIVE_KIND[many] = 'plural';
  if (note) ADJECTIVE_NOTE[many] = `${quote(many)} is ${quote(one)} for more than one: ${note}.`;
}
for (const fixed of ['cinza', 'rosa']) {
  ADJECTIVE_KIND[fixed] = 'singular';
  ADJECTIVE_NOTE[fixed] = `${quote(fixed)} is the same for o and a words.`;
}
const agrees = (adjective: string, kind: string) => {
  const adj = ADJECTIVE_KIND[key(adjective)];
  return Boolean(adj) && (adj.includes(' ') ? adj === kind : kind.endsWith(adj));
};
const agreementNote = (adjective: string, noun: string, kind: string) => {
  const word = key(adjective);
  if (ADJECTIVE_NOTE[word]) return ADJECTIVE_NOTE[word];
  if (!ADJECTIVE_KIND[word].includes(' ')) return `${quote(adjective)} is the same for o and a words; it only adds -s for more than one.`;
  const ending = /(os|as|o|a)$/.exec(word);
  return ending ? `${quote(adjective)} matches ${quote(noun)} (${kind}), so it ends in “-${ending[1]}”.`
    : `${quote(adjective)} is the form that matches ${quote(noun)} (${kind}).`;
};

// Numbers. Only “dois/duas” (two) shows gender: dois carros, duas cadeiras.
const NUMBER_NAMES = new Set(('zero um dois três quatro cinco seis sete oito nove dez onze doze treze catorze quinze dezesseis '
  + 'dezessete dezoito dezenove vinte trinta quarenta cinquenta sessenta setenta oitenta noventa').split(' '));
const COUNTS = new Set([...NUMBER_NAMES].filter(number => !['zero', 'um'].includes(number)));
COUNTS.add('duas');
const AGES = new Set('onze doze treze catorze quinze dezesseis dezessete dezoito dezenove vinte'.split(' '));
const HOURS = new Set('duas três quatro cinco seis sete oito nove dez onze doze'.split(' '));
const countFits = (number: string, kind: string) => isPlural(kind)
  && (number === 'dois' ? gender(kind) === 'masculine' : number === 'duas' ? gender(kind) === 'feminine' : true);
const countNote = (number: string, noun: string) => (number === 'dois' || number === 'duas'
  ? `${quote(number)} (two) counts the things and matches ${quote(noun)}: “dois” for o words, “duas” for a words.`
  : `${quote(number)} counts the things, so it comes first.`);

// Possessives agree with the thing owned; dele/dela/deles (of him, her, them) come after it.
const POSSESSIVE: Record<string, [string, string]> = {};
for (const [stem, english] of [['meu', 'my'], ['seu', 'your'], ['nosso', 'our']]) {
  const feminine = stem === 'meu' ? 'minha' : stem === 'seu' ? 'sua' : 'nossa';
  Object.assign(POSSESSIVE, { [stem]: [M, english], [feminine]: [F, english], [`${stem}s`]: [MP, english], [`${feminine}s`]: [FP, english] });
}
const OWNERS: Record<string, [string, string]> = { dele: ['his', 'ele'], dela: ['her', 'ela'], deles: ['their', 'eles'], delas: ['their', 'elas'] };
const DEMONSTRATIVE_KIND: Record<string, string> = {
  este: M, esta: F, estes: MP, estas: FP, esse: M, essa: F, esses: MP, essas: FP,
};
// Contractions: a preposition joins the article that follows it.
const CONTRACTION: Record<string, [string, string, string]> = {
  no: ['em', 'o', M], na: ['em', 'a', F], nos: ['em', 'os', MP], nas: ['em', 'as', FP],
  do: ['de', 'o', M], da: ['de', 'a', F], dos: ['de', 'os', MP], das: ['de', 'as', FP],
  ao: ['a', 'o', M], à: ['a', 'a', F], aos: ['a', 'os', MP], às: ['a', 'as', FP],
};

// People: who someone is and the forms the verb takes.
const PRONOUN: Record<string, [string, string]> = {
  eu: ['1s', 'any'], você: ['3s', 'any'], ele: ['3s', M], ela: ['3s', F], nós: ['1p', 'any'], eles: ['3p', MP], elas: ['3p', FP],
};
const NAME_KIND: Record<string, string> = { ana: F, sofia: F, luis: M };
// Jobs and nationalities agree with the person: -o/-or for him, -a/-ora for her; the others never change.
const PERSON_WORD: Record<string, string> = {};
for (const [man, woman] of [['mexicano', 'mexicana'], ['espanhol', 'espanhola'], ['médico', 'médica'], ['cozinheiro', 'cozinheira'],
  ['agricultor', 'agricultora'], ['enfermeiro', 'enfermeira'], ['garçom', 'garçonete'], ['cantor', 'cantora'],
  ['trabalhador', 'trabalhadora'], ['mecânico', 'mecânica']]) {
  PERSON_WORD[man] = 'masculine';
  PERSON_WORD[woman] = 'feminine';
}
for (const word of ['canadense', 'estadunidense', 'motorista', 'policial', 'artista', 'estudante']) PERSON_WORD[word] = 'any';
const FEELINGS: Record<string, [string, string]> = {
  feliz: ['happy', 'any'], triste: ['sad', 'any'], doente: ['sick', 'any'], bem: ['fine', 'any'],
  cansado: ['tired', M], cansada: ['tired', F], bravo: ['angry', M], brava: ['angry', F],
};
// Hunger, thirst and fear use estar com + a noun: estou com fome, “I am with hunger”.
const WITH_FEELINGS: Record<string, string> = { fome: 'hungry', sede: 'thirsty', medo: 'afraid' };
const STATES: Record<string, string> = { sentado: M, sentada: F, sentados: MP, sentadas: FP };
const ACTIONS = new Set(('comendo bebendo lendo escrevendo correndo nadando dormindo brincando estudando trabalhando '
  + 'cozinhando falando tomando').split(' '));

// Present tense: the ending says who does it. Forms: eu, ele/ela/você, nós, eles/elas.
const PERSONS = ['1s', '3s', '1p', '3p'];
const WHO_ENGLISH: Record<string, string> = { '1s': 'I', '3s': 'he or she', '1p': 'we', '3p': 'they' };
const VERB_TABLE: [string, string, string[]][] = [
  ['ser', 'be', ['sou', 'é', 'somos', 'são']], ['estar', 'be', ['estou', 'está', 'estamos', 'estão']],
  ['ter', 'have', ['tenho', 'tem', 'temos', 'têm']], ['acordar', 'wake up', ['acordo', 'acorda', 'acordamos', 'acordam']],
  ['lavar', 'wash', ['lavo', 'lava', 'lavamos', 'lavam']], ['escovar', 'brush', ['escovo', 'escova', 'escovamos', 'escovam']],
  ['tomar', 'drink', ['tomo', 'toma', 'tomamos', 'tomam']], ['abrir', 'open', ['abro', 'abre', 'abrimos', 'abrem']],
  ['fechar', 'close', ['fecho', 'fecha', 'fechamos', 'fecham']], ['limpar', 'clean', ['limpo', 'limpa', 'limpamos', 'limpam']],
  ['trabalhar', 'work', ['trabalho', 'trabalha', 'trabalhamos', 'trabalham']], ['estudar', 'study', ['estudo', 'estuda', 'estudamos', 'estudam']],
  ['brincar', 'play', ['brinco', 'brinca', 'brincamos', 'brincam']], ['correr', 'run', ['corro', 'corre', 'corremos', 'correm']],
  ['vir', 'come', ['venho', 'vem', 'vimos', 'vêm']], ['encontrar', 'find', ['encontro', 'encontra', 'encontramos', 'encontram']],
  ['ver', 'see', ['vejo', 'vê', 'vemos', 'veem']], ['fazer', 'make', ['faço', 'faz', 'fazemos', 'fazem']],
  ['usar', 'use', ['uso', 'usa', 'usamos', 'usam']], ['beber', 'drink', ['bebo', 'bebe', 'bebemos', 'bebem']],
  ['comer', 'eat', ['como', 'come', 'comemos', 'comem']], ['querer', 'want', ['quero', 'quer', 'queremos', 'querem']],
  ['precisar', 'need', ['preciso', 'precisa', 'precisamos', 'precisam']], ['gostar', 'like', ['gosto', 'gosta', 'gostamos', 'gostam']],
  ['almoçar', 'eat lunch', ['almoço', 'almoça', 'almoçamos', 'almoçam']], ['custar', 'cost', ['custo', 'custa', 'custamos', 'custam']],
  ['comprar', 'buy', ['compro', 'compra', 'compramos', 'compram']], ['pagar', 'pay', ['pago', 'paga', 'pagamos', 'pagam']],
  ['caminhar', 'walk', ['caminho', 'caminha', 'caminhamos', 'caminham']], ['ir', 'go', ['vou', 'vai', 'vamos', 'vão']],
  ['subir', 'get on', ['subo', 'sobe', 'subimos', 'sobem']], ['descer', 'get off', ['desço', 'desce', 'descemos', 'descem']],
  ['poder', 'can', ['posso', 'pode', 'podemos', 'podem']], ['chegar', 'arrive', ['chego', 'chega', 'chegamos', 'chegam']],
  ['pegar', 'take', ['pego', 'pega', 'pegamos', 'pegam']], ['sair', 'leave', ['saio', 'sai', 'saímos', 'saem']],
  ['dirigir', 'drive', ['dirijo', 'dirige', 'dirigimos', 'dirigem']], ['visitar', 'visit', ['visito', 'visita', 'visitamos', 'visitam']],
  ['cantar', 'sing', ['canto', 'canta', 'cantamos', 'cantam']], ['jogar', 'play', ['jogo', 'joga', 'jogamos', 'jogam']],
  ['falar', 'speak', ['falo', 'fala', 'falamos', 'falam']], ['entender', 'understand', ['entendo', 'entende', 'entendemos', 'entendem']],
  ['vestir', 'get dressed', ['visto', 'veste', 'vestimos', 'vestem']], ['chamar', 'call', ['chamo', 'chama', 'chamamos', 'chamam']],
];
const BE_ENGLISH: Record<string, string> = { '1s': 'I am', '3s': 'he or she is', '1p': 'we are', '3p': 'they are' };
const HAVE_ENGLISH: Record<string, string> = { '1s': 'I have', '3s': 'he or she has', '1p': 'we have', '3p': 'they have' };
const thirdPerson = (english: string) => english.replace(/^(\w+)/, (verb: string) => (verb === 'go' ? 'goes'
  : verb === 'can' ? 'can' : /(sh|ch|ss|x)$/.test(verb) ? `${verb}es` : `${verb}s`));
type Verb = { infinitive: string; person: string; english: string };
const VERB: Record<string, Verb> = {};
for (const [infinitive, english, forms] of VERB_TABLE) {
  forms.forEach((form, at) => {
    const person = PERSONS[at];
    const meaning = infinitive === 'ser' || infinitive === 'estar' ? BE_ENGLISH[person]
      : infinitive === 'ter' ? HAVE_ENGLISH[person]
      : `${WHO_ENGLISH[person]} ${person === '3s' ? thirdPerson(english) : english}`;
    VERB[form] = { infinitive, person, english: meaning };
  });
}
const FORM_NOTE: Record<string, string> = {
  '1s': 'the “eu” form', '3s': 'the form for one person or thing', '1p': 'the “nós” form', '3p': 'the form for more than one',
};
const DROPPED: Record<string, string> = { '1s': '“eu”', '3s': '“ele” or “ela”', '1p': '“nós”', '3p': '“eles”' };
// Reflexive verbs: in Brazil “me” and “se” go right before the verb (eu me visto, você se chama).
const REFLEXIVE: Record<string, string> = { visto: 'I get dressed, I dress myself', chamo: 'my name is, I call myself' };
// Activities in their -r form (the infinitive), with the words that complete them.
const ACTIVITIES: Record<string, [string[], string][]> = {
  ver: [[['tv'], 'watch TV']], escutar: [[['música'], 'listen to music']], dançar: [[[], 'dance']], desenhar: [[[], 'draw']],
  pintar: [[[], 'paint']], andar: [[['de', 'bicicleta'], 'ride a bike']], tirar: [[['fotos'], 'take photos']],
  jogar: [[['futebol'], 'play soccer']], ler: [[[], 'read']], atravessar: [[[], 'cross']], ir: [[[], 'go']],
};
const COMMANDS: Record<string, string> = { passe: 'go past', vire: 'turn', atravesse: 'cross', pare: 'stop' };
const SEQUENCE: Record<string, string> = { primeiro: 'First', depois: 'After that', então: 'Then' };
const WEATHER_FAZ: Record<string, [string, string]> = { sol: ['sunny', 'sun'], vento: ['windy', 'wind'], frio: ['cold', 'cold'], calor: ['hot', 'heat'] };
const WEATHER_ESTA: Record<string, string> = { nublado: 'cloudy', chovendo: 'raining', agradável: 'nice' };
// Fixed phrases and questions: each word in order, with what it does.
const FIXED: Record<string, string[]> = {
  'o que é isso': ['“O” starts “O que” (what).', '“que” follows “O”: “O que” is “what”.', '“é” comes right after “O que”.',
    '“isso” (that) is the thing you point to, so it comes last.'],
  'como você se chama': ['“Como” (how) starts the question.', '“você” (you) comes right after “Como”.',
    '“se” (yourself) goes right before “chama”: in Brazil it comes before the verb.', '“chama” ends it: Portuguese asks how you call yourself.'],
  'quantos anos você tem': ['“Quantos” (how many) starts the question and matches “anos”, an o word.', '“anos” (years) comes right after “Quantos”.',
    '“você” comes after “Quantos anos”.', '“tem” (have) ends it: Portuguese asks how many years you have.'],
  'de onde você é': ['“De” (from) starts the question in Portuguese.', '“onde” (where) comes right after “De”.', '“você” comes after “De onde”.',
    '“é” ends it: “De onde você é?” is “Where are you from?”.'],
  'no que você trabalha': ['“No” is “em” + “o”: Portuguese asks “in what” you work, so it comes first.', '“que” (what) comes right after “No”.',
    '“você” comes after “No que”.', '“trabalha” (work) ends it: the question asks your job.'],
  'qual é o seu endereço': ['“Qual” (which, what) starts the question.', '“é” comes right after “Qual”.',
    '“o” can come before a possessive in Portuguese; it matches “endereço”.', '“seu” (your) goes right before “endereço” and matches it.',
    '“endereço” (address) ends the question.'],
  'que dia é hoje': ['“Que” (what) starts the question.', '“dia” (day) comes right after “Que”.', '“é” comes after “Que dia”.', '“hoje” (today) ends the question.'],
  'que horas são': ['“Que” (what) starts the question.', '“horas” (hours) comes right after “Que”.', '“são” ends it: Portuguese asks “what hours are they”.'],
  'como está o tempo hoje': ['“Como” (how) starts the question.', '“está” comes right after “Como”.', '“o” is the article for “tempo”.',
    '“tempo” (weather) comes right after “o”.', '“hoje” (today) ends the question.'],
  'em que posso ajudar': ['“Em” (in) starts the question.', '“que” (what) comes right after “Em”.', '“posso” (I can) comes after “Em que”.',
    '“ajudar” (help) ends it: “Em que posso ajudar?” is “How can I help?”.'],
  'você pode me ajudar': ['“Você” (you) is who you ask, so it comes first.', '“pode” (can) comes right after “Você”, in the form “você” takes.',
    '“me” goes right before “ajudar”: in Brazil it comes before the verb it belongs to.', '“ajudar” (help) ends the question.'],
  oi: ['“Oi” (hi) is a greeting on its own.'],
  obrigado: ['“obrigado” (thank you) is said on its own; a woman says “obrigada”.'],
  'muito obrigado': ['“Muito” (very much) comes first.', '“obrigado” (thank you) comes right after “Muito”.'],
  'por favor': ['“por” starts “por favor” (please).', '“favor” ends “por favor”.'],
  'com licença': ['“Com” starts “Com licença” (excuse me).', '“licença” ends “Com licença”.'],
  desculpe: ['“Desculpe” (sorry) is said on its own.'],
  'tudo bem': ['“Tudo” (everything) starts “Tudo bem” (OK).', '“bem” (well) ends it: “Tudo bem” is “OK”.'],
  'eu também': ['“Eu” (I) comes first.', '“também” (too) comes after “Eu”: “Eu também” is “Me too”.'],
  'eu também não': ['“Eu” (I) comes first.', '“também” (also) comes after “Eu”.', '“não” ends it: “Eu também não” is “Me neither”.'],
  'aqui está': ['“Aqui” (here) comes first.', '“está” comes after “Aqui”: “Aqui está” is “Here you are”.'],
  'não entendo': ['“Não” goes right before the verb.', '“entendo” (I understand) comes right after “Não”.'],
  repita: ['“Repita” (repeat) asks someone to say it again.'],
  'siga reto': ['“Siga” (keep going) tells someone what to do, so it comes first.', '“reto” (straight) comes right after “Siga”.'],
  'fale devagar': ['“Fale” (speak) tells someone what to do, so it comes first.', '“devagar” (slowly) comes right after “Fale”.'],
  'de que cor é': ['“De” starts the question: Portuguese asks “of what color”.', '“que” (what) comes right after “De”.',
    '“cor” follows “De que”: “De que cor” is “What color”.', '“é” comes last: one thing.'],
  'de que cor são': ['“De” starts the question: Portuguese asks “of what color”.', '“que” (what) comes right after “De”.',
    '“cor” follows “De que”: “De que cor” is “What color”.', '“são” comes last: more than one thing.'],
  sim: ['“Sim” (yes) answers first; the rest of the answer follows.'],
  'não': ['“Não” (no) answers first; a second “não” goes before the verb.'],
};

type Relation = { start: number; end: number; explanation: string };
type ClausePlan = { explanations: string[]; relations: Relation[]; supported: boolean };
type Phrase = { text: string; kind: string };
type Noun = { length: number; kind: string; text: string; english: string; note: string };

function teachClause(text: string): ClausePlan {
  const tokens = portugueseWords(text);
  const lower = tokens.map(key);
  const explanations: string[] = tokens.map(() => '');
  const relations: Relation[] = [];
  let index = 0;
  const word = (at: number) => tokens[at] || '';
  const low = (at: number) => lower[at] || '';
  const span = (start: number, end: number) => tokens.slice(start, end).join(' ');
  const relate = (start: number, end: number, explanation: string) => { relations.push({ start, end, explanation }); };
  const fail = (): ClausePlan => ({ explanations, relations, supported: false });
  const done = (): ClausePlan => ({ explanations, relations, supported: index === tokens.length && explanations.every(Boolean) });
  const attempt = (part: () => boolean) => {
    const at = index;
    const saved = explanations.slice();
    const kept = relations.length;
    if (part()) return true;
    index = at;
    saved.forEach((value, i) => { explanations[i] = value; });
    relations.length = kept;
    return false;
  };
  if (!tokens.length) return fail();

  const nounAt = (at: number): Noun | null => {
    for (const [parts, kind, english, note] of COMPOUNDS) {
      if (parts.every((part, i) => low(at + i) === part)) return { length: parts.length, kind, text: span(at, at + parts.length), english, note };
    }
    const kind = NOUN_KIND[low(at)];
    return kind ? { length: 1, kind, text: word(at), english: '', note: '' } : null;
  };
  const takeNoun = (at: number, noun: Noun) => {
    // The words after the first one of a multi-word name.
    for (let i = 1; i < noun.length; i++) {
      explanations[at + i] = `${quote(word(at + i))} is part of ${quote(noun.text)} (${noun.english})${noun.note ? `; ${noun.note}` : ', one name in this order'}.`;
    }
    if (noun.length > 1) relate(at, at + noun.length, `${quote(noun.text)} (${noun.english}) is one name: its words always come in this order.`);
  };
  const modifiers = (noun: Noun, kind: string) => {
    // A color or size after the noun, then whose it is (dele, dela, deles).
    const nounEnd = index;
    const adjective = word(index);
    if (ADJECTIVE_KIND[key(adjective)] && agrees(adjective, kind)) {
      explanations[index] = `${quote(adjective)} comes after ${quote(noun.text)} in Portuguese and matches it.`;
      relate(nounEnd - noun.length, index + 1, `The color or size comes after the noun: ${quote(`${noun.text} ${adjective}`)}.`);
      index += 1;
    }
    const owner = OWNERS[low(index)];
    if (owner) {
      explanations[index] = `${quote(word(index))} (${owner[0]}) comes after the thing: it is “de” + “${owner[1]}”, “of ${owner[1] === 'ele' ? 'him' : owner[1] === 'ela' ? 'her' : 'them'}”.`;
      index += 1;
    }
  };
  const nounPhrase = (): Phrase | null => {
    // o menino, uma mesa, o próximo ponto, o livro azul, a bolsa dele.
    const at = index;
    const kind = ARTICLE_KIND[low(at)];
    if (!kind) return null;
    let at2 = at + 1;
    const next = low(at2) === 'próximo' ? M : low(at2) === 'próxima' ? F : '';
    if (next) {
      if (next !== kind) return null;
      at2 += 1;
    }
    const noun = nounAt(at2);
    if (!noun || noun.kind !== kind) return null;
    explanations[at] = `${quote(word(at))} is the ${kind} article for ${quote(noun.text)}, so it comes first.`;
    if (next) explanations[at + 1] = `${quote(word(at + 1))} (next) goes before the noun, right after the article, and matches it.`;
    explanations[at2] = `${quote(word(at2))} comes right after ${quote(word(at2 - 1))}.`;
    takeNoun(at2, noun);
    relate(at, at2 + noun.length, `In ${quote(span(at, at2 + noun.length))} the article comes first and matches the noun.`);
    index = at2 + noun.length;
    modifiers(noun, kind);
    const owner = OWNERS[low(index - 1)] ? index - 1 : -1;
    if (owner > 0) relate(at, index, `${quote(span(at, index))}: Portuguese says whose it is after the thing.`);
    return { text: span(at, index), kind };
  };
  const possessivePhrase = (): Phrase | null => {
    // meu livro, a minha casa, nossos livros, suas três maçãs, minhas calças azuis.
    const at = index;
    const lead = ['o', 'a', 'os', 'as'].includes(low(at)) && POSSESSIVE[low(at + 1)] ? 1 : 0;
    const owned = POSSESSIVE[low(at + lead)];
    if (!owned) return null;
    const [kind, english] = owned;
    if (lead && ARTICLE_KIND[low(at)] !== kind) return null;
    let at2 = at + lead + 1;
    const counted = COUNTS.has(low(at2)) ? at2 : -1;
    if (counted >= 0) at2 += 1;
    const noun = nounAt(at2);
    if (!noun || noun.kind !== kind || (counted >= 0 && !countFits(low(counted), kind))) return null;
    if (lead) explanations[at] = `${quote(word(at))} can come before a possessive in Portuguese; it matches ${quote(noun.text)}.`;
    explanations[at + lead] = `${quote(word(at + lead))} (${english}) goes right before ${quote(noun.text)} and matches it: ${kind}.`;
    if (counted >= 0) explanations[counted] = `${quote(word(counted))} counts the things, right after ${quote(word(at + lead))}.`;
    explanations[at2] = `${quote(word(at2))} comes right after ${quote(word(at2 - 1))}.`;
    takeNoun(at2, noun);
    relate(at, at2 + noun.length, `${quote(span(at, at2 + noun.length))}: the possessive comes first and matches the noun.`);
    index = at2 + noun.length;
    modifiers(noun, kind);
    return { text: span(at, index), kind };
  };
  const contracted = (at: number): Phrase | null => {
    // no parque, na escola, do celular, ao shopping, à biblioteca.
    const parts = CONTRACTION[low(at)];
    if (!parts) return null;
    const noun = nounAt(at + 1);
    if (!noun || noun.kind !== parts[2]) return null;
    explanations[at] = `${quote(word(at))} is “${parts[0]}” + “${parts[1]}”: they join into one word before ${quote(noun.text)}, ${wordKind(noun.kind)}.`;
    explanations[at + 1] = `${quote(word(at + 1))} comes right after ${quote(word(at))}.`;
    takeNoun(at + 1, noun);
    relate(at, at + 1 + noun.length, `${quote(word(at))} is “${parts[0]}” + “${parts[1]}” in one word, before ${quote(noun.text)}.`);
    index = at + 1 + noun.length;
    modifiers(noun, noun.kind);
    return { text: span(at, index), kind: noun.kind };
  };
  const quantity = (): string => {
    // um pouco de + food; a number + plural noun; a bare food or plural; or a noun phrase.
    const at = index;
    if (low(at) === 'um' && low(at + 1) === 'pouco' && low(at + 2) === 'de' && MASS.has(low(at + 3))) {
      explanations[at] = '“um” starts “um pouco de” (a little, some).';
      explanations[at + 1] = '“pouco” follows “um”: “um pouco de” is “a little”.';
      explanations[at + 2] = '“de” links “um pouco” to the food.';
      explanations[at + 3] = `${quote(word(at + 3))} is a food you do not count, so it takes no article after “um pouco de”.`;
      relate(at, at + 4, `${quote(span(at, at + 4))}: “um pouco de” + a food you do not count.`);
      index += 4;
      return span(at, index);
    }
    if (COUNTS.has(low(at))) {
      const noun = nounAt(at + 1);
      if (!noun || !countFits(low(at), noun.kind)) return '';
      explanations[at] = countNote(low(at), noun.text);
      explanations[at + 1] = `${quote(word(at + 1))} is plural and comes right after the number.`;
      takeNoun(at + 1, noun);
      relate(at, at + 2, `The number comes before the plural noun: ${quote(`${word(at)} ${noun.text}`)}.`);
      index = at + 1 + noun.length;
      modifiers(noun, noun.kind);
      return span(at, index);
    }
    const bare = nounAt(at);
    if (bare && bare.length === 1 && MASS.has(low(at))) {
      explanations[at] = `${quote(word(at))} is a food or thing you do not count, so it needs no article here.`;
      index += 1;
      return word(at);
    }
    if (bare && isPlural(bare.kind)) {
      explanations[at] = `${quote(word(at))} is plural and means some in general, so it needs no article.`;
      takeNoun(at, bare);
      index += bare.length;
      modifiers(bare, bare.kind);
      return span(at, index);
    }
    return (possessivePhrase() || nounPhrase())?.text || '';
  };
  const items = (): string => {
    // One thing, or two joined by “e”: café e ovos, uma batata e um tomate.
    const start = index;
    const first = quantity();
    if (!first) return '';
    if (low(index) === 'e') {
      const andAt = index;
      index += 1;
      const second = quantity();
      if (!second) return '';
      explanations[andAt] = `“e” (and) joins ${quote(first)} and ${quote(second)}, so it goes between them.`;
    }
    return span(start, index);
  };
  const timePhrase = () => {
    // à uma; às nove horas: “a” + the article of the hour.
    const at = index;
    if (low(at) === 'à' && low(at + 1) === 'uma') {
      explanations[at] = '“à” is “a” + “a”: “à uma” is “at one”, for one o’clock.';
      explanations[at + 1] = '“uma” (one) is the hour, an a word like “hora”.';
      relate(at, at + 2, 'The time comes last: “à uma” (at one o’clock).');
      index += 2;
      return true;
    }
    if (low(at) !== 'às' || !HOURS.has(low(at + 1)) || low(at + 2) !== 'horas') return false;
    explanations[at] = `“às” is “a” + “as”: “at” before the hours, which are a words.`;
    explanations[at + 1] = `${quote(word(at + 1))} is the hour, right after “às”.`;
    explanations[at + 2] = '“horas” (hours, o’clock) comes after the number.';
    relate(at, at + 3, `The time comes last: ${quote(span(at, at + 3))}.`);
    index += 3;
    return true;
  };
  const dayPart = () => {
    // de manhã, de tarde: “de” + the part of the day, with no article.
    const at = index;
    if (low(at) !== 'de' || !PARTS_OF_DAY[low(at + 1)]) return false;
    explanations[at] = `“de” starts ${quote(span(at, at + 2))} (${PARTS_OF_DAY[low(at + 1)]}), with no article.`;
    explanations[at + 1] = `${quote(word(at + 1))} says which part of the day; when comes after the verb.`;
    relate(at, at + 2, `When comes after the verb: ${quote(span(at, at + 2))}.`);
    index += 2;
    return true;
  };
  const place = () => {
    // Where, where to, how you travel: no parque, embaixo da mesa, ao lado do sofá, de ônibus, para casa.
    const start = index;
    const first = low(start);
    const where = () => { relate(start, index, `Where comes after the verb: ${quote(span(start, index))}.`); return true; };
    if (first === 'aqui' || first === 'ali') {
      explanations[start] = `${quote(word(start))} (${first === 'aqui' ? 'here' : 'there'}) comes last.`;
      index += 1;
      return true;
    }
    if (first === 'ao' && low(start + 1) === 'lado') {
      explanations[start] = '“ao” starts “ao lado de” (next to).';
      explanations[start + 1] = '“lado” (side) follows “ao”; “de” joins the next article.';
      return CONTRACTION[low(start + 2)]?.[0] === 'de' && contracted(start + 2) ? where() : false;
    }
    if (['embaixo', 'perto', 'longe'].includes(first)) {
      const english = first === 'embaixo' ? 'under' : first === 'perto' ? 'near' : 'far';
      explanations[start] = `${quote(word(start))} (${english}) comes before “de” and the place; “de” joins the article.`;
      return CONTRACTION[low(start + 1)]?.[0] === 'de' && contracted(start + 1) ? where() : false;
    }
    if (first === 'em' && low(start + 1) === 'frente') {
      explanations[start] = '“em” starts “em frente a” (across from).';
      explanations[start + 1] = '“frente” (front) follows “em”; “a” joins the next article.';
      return CONTRACTION[low(start + 2)]?.[0] === 'a' && contracted(start + 2) ? where() : false;
    }
    if (first === 'em' && ['um', 'uma'].includes(low(start + 1))) {
      explanations[start] = '“em” (in) comes before the place or time.';
      index += 1;
      return nounPhrase() ? where() : false;
    }
    if (first === 'sobre') {
      explanations[start] = '“sobre” (on) comes before the thing underneath.';
      index += 1;
      return nounPhrase() ? where() : false;
    }
    if (first === 'entre') {
      explanations[start] = '“entre” (between) comes before the two places.';
      index += 1;
      if (!nounPhrase() || low(index) !== 'e') return false;
      explanations[index] = '“e” (and) joins the two places after “entre”.';
      index += 1;
      if (!nounPhrase()) return false;
      relate(start, index, `${quote(span(start, index))}: “entre” + one place + “e” + the other.`);
      return true;
    }
    if (first === 'para' || first === 'até') {
      explanations[start] = first === 'para' ? '“para” (to) comes before where someone goes.' : '“até” (to, as far as) comes before where you walk to.';
      index += 1;
      if (first === 'para' && low(index) === 'casa') {
        explanations[index] = '“casa” takes no article in “para casa” (home).';
        index += 1;
        return where();
      }
      return possessivePhrase() || nounPhrase() ? where() : false;
    }
    if (first === 'de' && ['ônibus', 'trem', 'táxi', 'avião', 'barco'].includes(low(start + 1))) {
      explanations[start] = '“de” (by) comes before the vehicle: Portuguese says “de ônibus”, “de trem”.';
      explanations[start + 1] = `${quote(word(start + 1))} takes no article after “de” for how you travel.`;
      index += 2;
      relate(start, index, `How you travel: ${quote(span(start, index))}.`);
      return true;
    }
    // A contraction already explains its two words (no parque); a longer place also says where it goes.
    if (CONTRACTION[first] && CONTRACTION[first][0] !== 'de') return contracted(start) ? (index - start > 2 ? where() : true) : false;
    return false;
  };
  const adjuncts = () => {
    // Where, when and how can follow one another after the verb.
    while (index < tokens.length) {
      if (!(attempt(timePhrase) || attempt(dayPart) || attempt(place))) return false;
    }
    return true;
  };
  const activity = (): string => {
    // ver TV, andar de bicicleta, dançar: the -r form names the activity.
    const at = index;
    const found = ACTIVITIES[low(at)]?.find(([tail]) => tail.every((part, i) => low(at + 1 + i) === part));
    if (!found) return '';
    const [tail, english] = found;
    const phrase = span(at, at + 1 + tail.length);
    explanations[at] = `${quote(word(at))} is the -r form (the infinitive), the way Portuguese names an activity.`;
    tail.forEach((_, i) => { explanations[at + 1 + i] = `${quote(word(at + 1 + i))} completes ${quote(phrase)} (${english}).`; });
    index = at + 1 + tail.length;
    if (tail.length) relate(at, index, `${quote(phrase)} is “${english}”: its words come in this order.`);
    return phrase;
  };

  // Short phrases, fixed questions and sequence words.
  const joined = lower.join(' ');
  if (FIXED[joined]) {
    FIXED[joined].forEach((why, at) => { explanations[at] = why; });
    return { explanations, relations, supported: FIXED[joined].length === tokens.length };
  }
  if (tokens.length === 1 && SEQUENCE[lower[0]]) {
    explanations[0] = `${quote(word(0))} (${SEQUENCE[lower[0]]}) starts the sentence; a comma follows it.`;
    return { explanations, relations, supported: true };
  }
  if (tokens.length === 2 && (joined === 'por último' || joined === 'em seguida')) {
    const english = joined === 'por último' ? 'Finally' : 'Next';
    explanations[0] = `${quote(word(0))} starts ${quote(span(0, 2))} (${english}).`;
    explanations[1] = `${quote(word(1))} ends ${quote(span(0, 2))}; a comma follows it.`;
    return { explanations, relations, supported: true };
  }
  {
    // Faz sol. Faz frio e vento. Hoje está nublado. Está chovendo. Faz frio de manhã.
    const lead = lower[0] === 'hoje' ? 1 : 0;
    const weatherAt = (at: number) => (low(at) === 'faz' && WEATHER_FAZ[low(at + 1)]) || (low(at) === 'está' && WEATHER_ESTA[low(at + 1)]);
    if (weatherAt(lead)) {
      if (lead) explanations[0] = '“Hoje” (today) comes first; the weather follows.';
      index = lead;
      const one = () => {
        const verb = low(index);
        const what = low(index + 1);
        const english = verb === 'faz' ? WEATHER_FAZ[what][0] : WEATHER_ESTA[what];
        explanations[index] = verb === 'faz'
          ? `${quote(word(index))} starts the weather: Portuguese says “faz ${what}” (it makes ${WEATHER_FAZ[what][1]}) for “it is ${english}”.`
          : `${quote(word(index))} starts the weather: “está ${what}” is “it is ${english}”.`;
        explanations[index + 1] = `${quote(word(index + 1))} (${english}) comes right after ${quote(word(index))}.`;
        relate(index, index + 2, `Weather: ${quote(span(index, index + 2))}, with no word for “it”.`);
        index += 2;
        return verb;
      };
      const verb = one();
      if (low(index) === 'e') {
        const andAt = index;
        index += 1;
        if (verb === 'faz' && WEATHER_FAZ[low(index)]) {
          explanations[index] = `${quote(word(index))} (${WEATHER_FAZ[low(index)][0]}) shares “faz” with the first weather word.`;
          index += 1;
        } else if (weatherAt(index)) one();
        else return fail();
        explanations[andAt] = '“e” (and) joins the two kinds of weather.';
      }
      if (index < tokens.length && !dayPart()) return fail();
      return done();
    }
  }
  if (lower[0] === 'são' && COUNTS.has(low(1)) && low(1) !== 'dois' && low(2) === 'horas') {
    // São sete horas da manhã.
    explanations[0] = '“São” starts the time: Portuguese says “they are … hours”, with “são” for every hour after one.';
    explanations[1] = `${quote(word(1))} is the hour.`;
    explanations[2] = '“horas” (hours, o’clock) comes after the number.';
    relate(0, 3, `Time: ${quote(span(0, 3))}.`);
    index = 3;
    if (low(3) === 'da' && PARTS_OF_DAY[low(4)]) {
      explanations[3] = `“da” is “de” + “a”: ${quote(span(3, 5))} is “${PARTS_OF_DAY[low(4)]}”.`;
      explanations[4] = `${quote(word(4))} says which part of the day.`;
      index = 5;
    }
    return done();
  }
  if (lower[0] === 'hoje' && lower[1] === 'é') {
    // Hoje é segunda-feira. Hoje é sábado.
    const day = DAYS.find(([parts]) => parts.every((part, i) => low(2 + i) === part));
    if (!day) return fail();
    explanations[0] = '“Hoje” (today) comes first.';
    explanations[1] = '“é” comes right after “Hoje”.';
    explanations[2] = `${quote(span(2, 2 + day[0].length))} (${day[1]}) is the day; Portuguese days have no capital letter.`;
    if (day[0].length > 1) explanations[3] = `“feira” is part of the weekday name ${quote(span(2, 4))}.`;
    index = 2 + day[0].length;
    return done();
  }
  if (lower[0] === 'quem' && (lower[1] === 'é' || lower[1] === 'são') && tokens.length === 3) {
    // Quem é ele? Quem são eles?
    const many = lower[1] === 'são';
    const pronoun = PRONOUN[low(2)];
    if (!pronoun || pronoun[0] !== (many ? '3p' : '3s') || low(2) === 'você') return fail();
    explanations[0] = '“Quem” (who) asks who, so the question starts with it.';
    explanations[1] = `${quote(word(1))} comes right after “Quem”: ${many ? 'more than one person' : 'one person'}.`;
    explanations[2] = `${quote(word(2))} is who you are asking about, so it comes last.`;
    relate(0, 2, `The question word comes first, then its verb: ${quote(span(0, 2))}.`);
    return { explanations, relations, supported: true };
  }
  if (lower[0] === 'o' && lower[1] === 'que' && PRONOUN[low(2)] && (low(3) === 'está' || low(3) === 'estão') && low(4) === 'fazendo' && tokens.length === 5) {
    // O que você está fazendo? O que eles estão fazendo?
    const person = PRONOUN[low(2)][0];
    if (VERB[low(3)].person !== person) return fail();
    explanations[0] = '“O” starts “O que” (what).';
    explanations[1] = '“que” follows “O”: “O que” is “what”.';
    explanations[2] = `${quote(word(2))} comes right after “O que”: Portuguese keeps who before the verb in the question.`;
    explanations[3] = `${quote(word(3))} comes right after ${quote(word(2))} and matches it.`;
    explanations[4] = '“fazendo” (doing) ends the question.';
    relate(2, 4, `The verb comes right after who it is about: ${quote(span(2, 4))}.`);
    return { explanations, relations, supported: true };
  }
  if (lower[0] === 'onde' && lower[1] === 'está') {
    // Onde está o celular?
    explanations[0] = '“Onde” (where) starts the question.';
    explanations[1] = '“está” comes right after “Onde”: where something is uses estar.';
    index = 2;
    const thing = nounPhrase();
    if (!thing || isPlural(thing.kind)) return fail();
    return done();
  }
  if (lower[0] === 'aonde' && PRONOUN[low(1)] && ['vai', 'vão'].includes(low(2)) && tokens.length === 3) {
    // Aonde você vai? Aonde ela vai?
    if (PRONOUN[low(1)][0] !== VERB[low(2)].person) return fail();
    explanations[0] = '“Aonde” (where to) starts the question.';
    explanations[1] = `${quote(word(1))} comes right after “Aonde”: Portuguese keeps who before the verb.`;
    explanations[2] = `${quote(word(2))} (go) ends the question and matches ${quote(word(1))}.`;
    relate(1, 3, `The verb comes right after who it is about: ${quote(span(1, 3))}.`);
    return { explanations, relations, supported: true };
  }
  if (lower[0] === 'como' && (PRONOUN[low(1)] || low(1) === 'está')) {
    // Como você está? Como está o avô? Como eu chego ao shopping?
    explanations[0] = '“Como” (how) starts the question.';
    if (low(1) === 'está') {
      explanations[1] = '“está” comes right after “Como”: how someone feels uses estar.';
      index = 2;
      const who = nounPhrase();
      if (!who || isPlural(who.kind)) return fail();
      relate(0, 2, '“Como está” asks how someone is, with estar.');
      return done();
    }
    if (low(1) === 'eu' && low(2) === 'chego') {
      explanations[1] = '“eu” (I) comes right after “Como”.';
      explanations[2] = '“chego” (I get there, I arrive) comes right after “eu”.';
      index = 3;
      if (!['ao', 'à'].includes(low(3)) || !contracted(3)) return fail();
      relate(0, 3, `Portuguese asks ${quote(span(0, tokens.length))}: how do I arrive at the place.`);
      return done();
    }
    if (low(2) !== 'está' || tokens.length !== 3 || PRONOUN[low(1)][0] !== '3s') return fail();
    explanations[1] = `${quote(word(1))} comes right after “Como”: Portuguese keeps who before the verb.`;
    explanations[2] = '“está” ends the question: how someone feels uses estar.';
    relate(1, 3, `The verb comes right after who it is about: ${quote(span(1, 3))}.`);
    return { explanations, relations, supported: true };
  }
  if (lower[0] === 'quanto' && lower[1] === 'custa') {
    // Quanto custa o leite?
    explanations[0] = '“Quanto” (how much) starts the question.';
    explanations[1] = '“custa” (costs) comes right after “Quanto”, for one thing.';
    index = 2;
    const thing = nounPhrase();
    if (!thing || isPlural(thing.kind)) return fail();
    relate(0, index, `Portuguese asks ${quote(span(0, index))}: how much costs the thing.`);
    return done();
  }
  if ((lower[0] === 'quantas' || lower[0] === 'quantos') && lower[2] === 'tem' && tokens.length === 3) {
    // Quantas maçãs tem?
    const kind = NOUN_KIND[low(1)] || '';
    if (!isPlural(kind) || (gender(kind) === 'masculine') !== (lower[0] === 'quantos')) return fail();
    explanations[0] = `${quote(word(0))} (how many) starts the question and matches ${quote(word(1))}: ${kind}.`;
    explanations[1] = `${quote(word(1))} is plural and comes right after ${quote(word(0))}.`;
    explanations[2] = '“tem” (are there) ends the question: in Brazil “tem” says what there is.';
    relate(0, 2, `${quote(span(0, 2))}: how many matches the noun.`);
    return { explanations, relations, supported: true };
  }
  if (lower[0] === 'que' && NOUN_KIND[low(1)] && low(2) === 'vai') {
    // Que ônibus vai ao museu?
    explanations[0] = '“Que” (which) starts the question.';
    explanations[1] = `${quote(word(1))} comes right after “Que”, with no article.`;
    explanations[2] = '“vai” (goes) comes after the vehicle.';
    index = 3;
    if (!['ao', 'à'].includes(low(3)) || !contracted(3)) return fail();
    return done();
  }
  if (lower[0] === 'a' && lower[1] === 'que' && lower[2] === 'horas' && ['sai', 'chega'].includes(low(3))) {
    // A que horas sai o trem?
    explanations[0] = '“A” (at) starts the question: Portuguese asks “at what hours”.';
    explanations[1] = '“que” (what) comes right after “A”.';
    explanations[2] = '“horas” (hours) comes after “que”: “A que horas” is “What time”.';
    explanations[3] = `${quote(word(3))} (${low(3) === 'sai' ? 'leaves' : 'arrives'}) comes before the vehicle in this question.`;
    index = 4;
    const thing = nounPhrase();
    if (!thing || isPlural(thing.kind)) return fail();
    relate(0, 3, '“A que horas” is “What time”.');
    return done();
  }
  if ((lower[0] === 'pode' && lower[1] === 'me' && lower[2] === 'dar') || (lower[0] === 'me' && lower[1] === 'dá')) {
    // Pode me dar café? Me dá suco?
    const polite = lower[0] === 'pode';
    if (polite) {
      explanations[0] = '“Pode” (can you) starts the polite request; Portuguese leaves out “você”.';
      explanations[1] = '“me” (to me) goes right before “dar”: in Brazil it comes before the verb it belongs to.';
      explanations[2] = '“dar” (give) is the -r form, right after “me”.';
      relate(0, 3, '“Pode me dar …?” is “Can you give me …?”: “me” goes before “dar”.');
    } else {
      explanations[0] = '“Me” (to me) comes first: in Brazil people ask for something with “Me dá …?”.';
      explanations[1] = '“dá” (give) comes right after “Me”.';
      relate(0, 2, '“Me dá …?” asks for something: “Me” before “dá”.');
    }
    index = polite ? 3 : 2;
    const start = index;
    if (!items()) return fail();
    relate(start, index, `What you ask for comes after the verb: ${quote(span(start, index))}.`);
    return done();
  }
  if (lower[0] === 'aqui' && (lower[1] === 'está' || lower[1] === 'estão')) {
    // Aqui está seu café. Aqui estão seu café e seus ovos.
    explanations[0] = '“Aqui” (here) comes first.';
    index = 2;
    const start = index;
    const first = quantity();
    if (!first) return fail();
    let many = /\b(os|as|meus|minhas|seus|suas|nossos|nossas)\b/i.test(first) || COUNTS.has(key(portugueseWords(first)[1] || ''));
    if (low(index) === 'e') {
      const andAt = index;
      index += 1;
      const second = quantity();
      if (!second) return fail();
      explanations[andAt] = `“e” joins ${quote(first)} and ${quote(second)}.`;
      many = true;
    }
    if (many !== (lower[1] === 'estão')) return fail();
    explanations[1] = `${quote(word(1))} comes right after “Aqui”: ${many ? '“estão” for more than one thing' : '“está” for one thing'}.`;
    relate(0, index, `${quote(`Aqui ${word(1)}`)} (here ${many ? 'are' : 'is'}) comes first, then what you hand over: ${quote(span(start, index))}.`);
    return done();
  }
  if (lower[0] === 'tem' && !(AGES.has(low(1)) && low(2) === 'anos')) {
    // Tem uma cama no quarto. Tem sete cadeiras. Tem um pouco de arroz.
    explanations[0] = '“Tem” (there is, there are) comes first: in Brazil “tem” says what there is, for one thing or more.';
    index = 1;
    const start = index;
    if (!items()) return fail();
    relate(start, index, `What there is comes right after “Tem”: ${quote(span(start, index))}.`);
    if (!adjuncts()) return fail();
    return done();
  }
  if (lower[0] === 'isso' && lower[1] === 'são') {
    // Isso são os Estados Unidos: ser agrees with the plural name after it.
    explanations[0] = '“Isso” (this, that) points to the place you show, so it comes first.';
    explanations[1] = '“são” comes after “Isso”: with “isso”, ser matches a plural noun after it.';
    index = 2;
    const named = nounPhrase();
    if (!named || !isPlural(named.kind)) return fail();
    relate(1, index, `${quote(span(1, index))}: “são” matches the plural ${quote(named.text)}.`);
    return done();
  }
  if (lower[0] === 'não' && ARTICLE_KIND[low(1)]) {
    // É um carro, não um ônibus: “não” + the other thing names what it is not.
    explanations[0] = '“não” comes first: Portuguese says “não um…” where English says “not a…”.';
    index = 1;
    const thing = nounPhrase();
    if (!thing) return fail();
    relate(0, index, `${quote(`não ${thing.text}`)} names what it is not.`);
    return done();
  }
  if (COMMANDS[lower[0]]) {
    // Passe o banco. Vire à esquerda na esquina. Atravesse a rua. Pare no museu.
    explanations[0] = `${quote(word(0))} (${COMMANDS[lower[0]]}) tells someone what to do, so it comes first.`;
    index = 1;
    if (lower[0] === 'vire' || lower[0] === 'pare') {
      if (!place()) return fail();
    } else if (!nounPhrase()) return fail();
    if (!adjuncts()) return fail();
    return done();
  }
  if (COUNTS.has(lower[0]) && !VERB[low(2)]) {
    // Três livros verdes: the number, the plural noun, then the color that matches it.
    const noun = nounAt(1);
    if (!noun || !countFits(lower[0], noun.kind)) return fail();
    explanations[0] = countNote(lower[0], noun.text);
    explanations[1] = `${quote(word(1))} is plural and comes right after the number.`;
    takeNoun(1, noun);
    relate(0, 2, `The number comes before the plural noun: ${quote(`${word(0)} ${noun.text}`)}.`);
    index = 1 + noun.length;
    if (index < tokens.length) {
      const adjective = word(index);
      if (!agrees(adjective, noun.kind)) return fail();
      explanations[index] = `${quote(adjective)} comes after ${quote(noun.text)}, not before it. ${agreementNote(adjective, noun.text, noun.kind)}`;
      relate(1, index + 1, `The color comes after the noun in Portuguese: ${quote(`${noun.text} ${adjective}`)}.`);
      index += 1;
    }
    return done();
  }
  if (tokens.length === 1 && MASS.has(lower[0])) {
    // Água, por favor: the thing you ask for, then “por favor”.
    explanations[0] = `${quote(word(0))} names what you ask for, so it comes first.`;
    return { explanations, relations, supported: true };
  }

  // Statements and yes/no questions: who, (não), the verb, then what, where and when.
  const subjectStart = index;
  let subject = '';
  let person = '';
  let pointer = '';
  const kinds: string[] = [];
  if (PRONOUN[lower[0]]) {
    subject = word(0);
    [person] = PRONOUN[lower[0]];
    kinds.push(PRONOUN[lower[0]][1]);
    explanations[0] = `${quote(subject)} is who the sentence is about, so it comes first.`;
    index = 1;
  } else if (NAME_KIND[lower[0]]) {
    subject = word(0);
    person = '3s';
    kinds.push(NAME_KIND[lower[0]]);
    explanations[0] = `${quote(subject)} is who the sentence is about, so it comes first.`;
    index = 1;
  } else if (DEMONSTRATIVE_KIND[lower[0]]) {
    pointer = DEMONSTRATIVE_KIND[lower[0]];
    subject = word(0);
    person = isPlural(pointer) ? '3p' : '3s';
    explanations[0] = `${quote(subject)} (${lower[0].startsWith('est') ? (isPlural(pointer) ? 'these' : 'this') : (isPlural(pointer) ? 'those' : 'that')}) points to the ${pointer} thing, so it comes first.`;
    index = 1;
  } else if (POSSESSIVE[lower[0]] || ARTICLE_KIND[lower[0]]) {
    const first = possessivePhrase() || nounPhrase();
    if (!first) return fail();
    subject = first.text;
    kinds.push(first.kind);
    person = isPlural(first.kind) ? '3p' : '3s';
    if (low(index) === 'e') {
      const andAt = index;
      index += 1;
      const second = possessivePhrase() || nounPhrase();
      if (!second) return fail();
      explanations[andAt] = `“e” joins ${quote(first.text)} and ${quote(second.text)}, so it goes between them.`;
      relate(subjectStart, index, 'One noun, then “e”, then the other; each noun keeps its own article.');
      subject = `${first.text} e ${second.text}`;
      kinds.push(second.kind);
      person = '3p';
    }
    // A noun phrase on its own: Um homem. O menino e a menina. A sala de jantar.
    if (index === tokens.length) return done();
  }
  // Reflexive: eu me visto, eu me chamo Ana.
  if (low(index) === 'me' && REFLEXIVE[low(index + 1)] && (!person || person === '1s')) {
    const at = index;
    explanations[at] = `“me” (myself) goes right before ${quote(word(at + 1))}: in Brazil it comes before the verb.`;
    explanations[at + 1] = `${quote(word(at + 1))} (${REFLEXIVE[low(at + 1)]}) comes right after “me”.`;
    relate(at, at + 2, `${quote(span(at, at + 2))}: “me” goes before the verb.`);
    index = at + 2;
    if (low(at + 1) === 'chamo') {
      if (!NAME_KIND[low(index)] || index + 1 !== tokens.length) return fail();
      explanations[index] = `${quote(word(index))} is the name, so it comes last.`;
      index += 1;
      return done();
    }
    if (!adjuncts()) return fail();
    return done();
  }
  const negation = low(index) === 'não' ? index : -1;
  if (negation >= 0) index += 1;
  const verbIndex = index;
  const verb = word(verbIndex);
  const info = VERB[key(verb)];
  if (!info) return fail();
  if (person && info.person !== person) return fail();
  if (!person) person = info.person;
  const plural = person.endsWith('p');
  const you = key(subject) === 'você';
  if (negation >= 0) {
    const notEnglish = info.infinitive === 'ser' || info.infinitive === 'estar' ? (person === '1s' ? 'am not' : plural ? 'are not' : 'is not')
      : info.infinitive === 'ter' ? (person === '3s' ? 'does not have' : 'do not have') : info.infinitive === 'poder' ? 'cannot'
      : person === '3s' ? 'does not' : 'do not';
    explanations[negation] = `“não” goes right before ${quote(verb)}: Portuguese says ${quote(`não ${verb}`)} where English says “${notEnglish}”.`;
    relate(negation, verbIndex + 1, `“não” comes before the verb: Portuguese says ${quote(`não ${verb}`)}, English says “${notEnglish}”.`);
  }
  const setVerbExplanation = (dropped: string, english = info.english) => {
    explanations[verbIndex] = subject
      ? `${quote(verb)} comes right after ${quote(negation >= 0 ? 'não' : subject)} and matches ${quote(subject)}: ${you ? 'the form for one person, which “você” takes' : FORM_NOTE[person]}.`
      : `${quote(verb)} ${negation >= 0 ? 'comes right after “não”' : 'starts the sentence'}: Portuguese leaves out ${dropped}, and ${quote(verb)} already means “${english}”.`;
  };
  setVerbExplanation(DROPPED[person]);
  if (subject) relate(subjectStart, verbIndex + 1, `The verb comes right after who it is about: ${quote(`${subject} ${negation >= 0 ? 'não ' : ''}${verb}`)}.`);
  index = verbIndex + 1;
  const next = low(index);
  const gender1 = kinds.length === 1 && kinds[0] !== 'any' ? gender(kinds[0]) : '';

  if (info.infinitive === 'ser') {
    const start = index;
    let complement = '';
    if (!subject && person === '3s') setVerbExplanation('“it”', 'it is');
    if (key(subject) === 'o preço') complement = quantity();
    if (!complement && !(subject === '' && SEASONS.has(next))) {
      const named = possessivePhrase() || nounPhrase();
      if (named) {
        if (pointer && named.kind !== pointer) return fail();
        complement = named.text;
        if (/^o número$/i.test(named.text) && NUMBER_NAMES.has(low(index))) {
          explanations[index] = `${quote(word(index))} names the number, so it comes right after “o número”.`;
          index += 1;
          complement = span(start, index);
        }
      }
    }
    if (!complement && pointer && isPlural(pointer) && NOUN_KIND[next] === pointer) {
      explanations[index] = `${quote(word(index))} is a plural, so after ${quote(verb)} it needs no article.`;
      complement = word(index);
      index += 1;
    }
    if (!complement && kinds.length === 1 && kinds[0].includes(' ') && !PRONOUN[key(subject)] && ADJECTIVE_KIND[next]) {
      // O carro é vermelho: a color or size after é/são matches the noun.
      if (!agrees(next, kinds[0])) return fail();
      explanations[index] = `${quote(word(index))} comes after ${quote(verb)}. ${agreementNote(word(index), subject, kinds[0])}`;
      complement = word(index);
      index += 1;
      relate(verbIndex, index, `After ${quote(verb)} comes the color or size, matching ${quote(subject)}: ${quote(complement)}.`);
      return done();
    }
    const personKind = PERSON_WORD[next];
    if (!complement && personKind && !plural && (personKind === 'any' || !gender1 || personKind === gender1)) {
      explanations[index] = personKind === 'any'
        ? `${quote(word(index))} comes right after ${quote(verb)} with no article; it is the same for a man or a woman.`
        : `${quote(word(index))} comes right after ${quote(verb)} with no article, and its ending matches ${gender1 ? quote(subject) : 'the person'} (${personKind}).`;
      if (!subject) setVerbExplanation('“ele” or “ela”');
      complement = word(index);
      index += 1;
    }
    if (!complement && NAME_KIND[next] && !pointer) {
      explanations[index] = `${quote(word(index))} is the name, so it comes right after ${quote(verb)}.`;
      complement = word(index);
      index += 1;
    }
    if (!complement && !plural && CONTRACTION[next]?.[0] === 'de') {
      // Sou do México. Ele é da Espanha. Sou dos Estados Unidos.
      const from = contracted(index);
      if (!from) return fail();
      explanations[start] = `${quote(word(start))} is “de” (from) + “${CONTRACTION[next][1]}”: country names take an article, so “de” joins it.`;
      complement = from.text;
    }
    if (!complement && key(verb) === 'são' && !pointer) {
      const bare = nounAt(index);
      if (bare && isPlural(bare.kind)) {
        explanations[index] = `${quote(word(index))} is a plural, so after “são” it needs no article.`;
        takeNoun(index, bare);
        index += bare.length;
        complement = span(start, index);
      }
    }
    if (!complement && !subject && key(verb) === 'é' && negation < 0) {
      // É pão. É primavera. É janeiro. É fim de semana.
      const bare = nounAt(index);
      if (MASS.has(next) || SEASONS.has(next) || MONTHS.has(next) || bare?.text.toLowerCase() === 'fim de semana') {
        explanations[index] = MASS.has(next) ? `${quote(word(index))} is a food or thing you do not count, so after “É” it takes no article.`
          : MONTHS.has(next) ? `${quote(word(index))} is the month; Portuguese months have no capital letter.`
          : `${quote(word(index))} names a time of the year or week: after “É” it takes no article.`;
        if (bare && bare.length > 1) takeNoun(index, bare);
        index += bare && bare.length > 1 ? bare.length : 1;
        complement = span(start, index);
      }
    }
    if (!complement && next === 'em' && MONTHS.has(low(index + 1)) && /anivers/i.test(subject)) {
      // Meu aniversário é em julho.
      explanations[index] = '“em” (in) comes before the month.';
      explanations[index + 1] = `${quote(word(index + 1))} is the month; Portuguese months have no capital letter.`;
      index += 2;
      complement = span(start, index);
    }
    if (!complement) return fail();
    const what = /^(do|da|dos|das)$/.test(low(start)) ? 'where someone is from' : low(start) === 'em' ? 'when it is'
      : /dólar/i.test(complement) ? 'the amount' : 'who or what it is';
    relate(verbIndex, index, `After ${quote(verb)} comes ${what}: ${quote(complement)}.`);
    return done();
  }
  if (info.infinitive === 'estar') {
    if (!subject && person === '3s') setVerbExplanation('“ele” or “ela”');
    if (ACTIONS.has(next)) {
      // O menino está comendo (pão) (no parque).
      explanations[index] = `${quote(word(index))} is the -ndo form, right after ${quote(verb)}: what is happening now.`;
      relate(verbIndex, index + 1, `${quote(`${verb} ${word(index)}`)}: estar + the -ndo form says what is happening now.`);
      index += 1;
      if (index < tokens.length && !['no', 'na', 'nos', 'nas'].includes(low(index))) {
        const start = index;
        if (!items()) return fail();
        relate(start, index, `What comes after the action: ${quote(span(start, index))}.`);
      }
      if (!adjuncts()) return fail();
      return done();
    }
    if (STATES[next]) {
      // sentado/sentada agrees with who is sitting; any masculine noun makes the group masculine.
      const state = STATES[next];
      const masculine = kinds.some(kind => kind.startsWith('masculine'));
      if (isPlural(state) !== plural || (kinds.length && kinds[0] !== 'any' && gender(state) !== (masculine ? 'masculine' : 'feminine'))) return fail();
      const mixed = plural && masculine && kinds.some(kind => kind.startsWith('feminine'));
      explanations[index] = `${quote(word(index))} describes how they are and matches ${plural ? 'more than one person' : 'one person'}, so it comes after ${quote(verb)}.`;
      relate(verbIndex, index + 1, mixed
        ? `${quote(verb)} + ${quote(word(index))}: a group with a masculine noun takes the masculine plural ${quote('sentados')}.`
        : `${quote(verb)} + ${quote(word(index))}: sitting is ${quote(next)}, never an -ndo form.`);
      index += 1;
      return done();
    }
    if (FEELINGS[next] || (next === 'muito' && low(index + 1) === 'bem')) {
      // Estou feliz. O avô está cansado. Estou muito bem.
      const very = next === 'muito' ? 1 : 0;
      const feeling = low(index + very);
      const [english, kind] = FEELINGS[feeling];
      if (kind !== 'any' && (plural || (gender1 && gender(kind) !== gender1))) return fail();
      if (very) explanations[index] = '“muito” (very) goes right before “bem”: “muito bem” is “great”.';
      explanations[index + very] = kind === 'any'
        ? `${quote(word(index + very))} (${very ? 'well' : english}) comes after ${quote(verb)}; it is the same for a man or a woman.`
        : `${quote(word(index + very))} (${english}) comes after ${quote(verb)}, and its ending matches ${gender1 ? quote(subject) : 'the speaker'} (${gender(kind)}).`;
      relate(verbIndex, index + very + 1, `How someone feels uses estar: ${quote(span(verbIndex, index + very + 1))}.`);
      index += very + 1;
      return done();
    }
    if (next === 'com' && WITH_FEELINGS[low(index + 1)]) {
      // Estou com fome. Ela está com medo.
      const feeling = low(index + 1);
      explanations[index] = `“com” (with) comes right after ${quote(verb)}: Portuguese says “estar com ${feeling}”, to be with ${feeling === 'fome' ? 'hunger' : feeling === 'sede' ? 'thirst' : 'fear'}.`;
      explanations[index + 1] = `${quote(word(index + 1))} (${WITH_FEELINGS[feeling]}) comes after “com”, with no article.`;
      relate(verbIndex, index + 2, `${quote(span(verbIndex, index + 2))} is “${subject ? BE_ENGLISH[person].split(' ').pop() : BE_ENGLISH[person]} ${WITH_FEELINGS[feeling]}”: estar com + the feeling.`);
      index += 2;
      return done();
    }
    const start = index;
    if (!place()) return fail();
    relate(verbIndex, index, `Where someone or something is uses estar: ${quote(span(verbIndex, index))}.`);
    if (index === start || !adjuncts()) return fail();
    return done();
  }
  if (info.infinitive === 'ter') {
    let had = '';
    if (AGES.has(next) && low(index + 1) === 'anos') {
      explanations[index] = `${quote(word(index))} is the age, so it comes right after ${quote(verb)}.`;
      explanations[index + 1] = '“anos” (years) comes after the number: Portuguese says how many years someone has.';
      relate(verbIndex, index + 2, `Age uses ter: ${quote(span(verbIndex, index + 2))}, not ser.`);
      had = span(index, index + 2);
      index += 2;
    }
    if (!had) {
      const start = index;
      had = items();
      if (!had) return fail();
      relate(verbIndex, index, `After ${quote(verb)} comes what someone has: ${quote(span(start, index))}.`);
    }
    return done();
  }
  if (info.infinitive === 'gostar' || info.infinitive === 'precisar') {
    // Eu gosto de café. Gosto de jogar futebol. Preciso de água. Sim, eu gosto.
    if (info.infinitive === 'gostar' && index === tokens.length) {
      explanations[verbIndex] = `${quote(verb)} ends the answer: what you like is already known, so Portuguese does not repeat it.`;
      return done();
    }
    if (next !== 'de') return fail();
    explanations[index] = `“de” comes right after ${quote(verb)}: Portuguese says “${info.infinitive} de”, with “de” before what ${info.infinitive === 'gostar' ? 'you like' : 'you need'}.`;
    const deAt = index;
    index += 1;
    const what = (info.infinitive === 'gostar' && activity()) || items();
    if (!what) return fail();
    relate(verbIndex, deAt + 1, `${quote(`${verb} de`)}: “${info.infinitive}” always takes “de”.`);
    if (!adjuncts()) return fail();
    return done();
  }
  if (info.infinitive === 'poder') {
    // Você pode atravessar aqui. Eles não podem ir de trem. Sim, posso.
    if (index === tokens.length) {
      explanations[verbIndex] = `${quote(verb)} (I can) answers on its own; Portuguese leaves out “eu”.`;
      return done();
    }
    const doing = activity();
    if (!doing) return fail();
    relate(verbIndex, verbIndex + 2, `${quote(span(verbIndex, verbIndex + 2))}: poder + the -r form.`);
    if (!adjuncts()) return fail();
    return done();
  }
  if (info.infinitive === 'querer' && ACTIVITIES[next]) {
    // Você quer ver TV? Você quer ler?
    if (!activity()) return fail();
    relate(verbIndex, verbIndex + 2, `${quote(span(verbIndex, verbIndex + 2))}: querer + the -r form.`);
    return done();
  }
  if (verb.toLowerCase() === 'vamos' && ACTIVITIES[next]) {
    // Vamos ver TV. Vamos ler no sábado: vamos + the -r form is “Let's …”.
    explanations[verbIndex] = `${quote(verb)} (we go) + the -r form is Portuguese for “Let’s …”.`;
    if (!activity()) return fail();
    relate(verbIndex, verbIndex + 2, `${quote(span(verbIndex, verbIndex + 2))}: “Vamos” + the -r form is “Let’s …”.`);
    if (!adjuncts()) return fail();
    return done();
  }
  if (info.infinitive === 'subir' || info.infinitive === 'descer') {
    // Eu subo no ônibus. Eu desço do táxi (no shopping).
    const link = info.infinitive === 'subir' ? 'em' : 'de';
    if (CONTRACTION[next]?.[0] !== link || !contracted(index)) return fail();
    relate(verbIndex, verbIndex + 3, `${info.infinitive === 'subir' ? '“subir em”' : '“descer de”'} is “${info.infinitive === 'subir' ? 'get on' : 'get off'}”: ${quote(span(verbIndex, verbIndex + 3))}.`);
    if (!adjuncts()) return fail();
    return done();
  }
  if (info.infinitive === 'tomar' && nounAt(index)?.text.toLowerCase() === 'café da manhã') {
    // Eu tomo café da manhã: “tomar café da manhã” is “have breakfast”.
    const meal = nounAt(index) as Noun;
    explanations[index] = `“café” starts “café da manhã” (breakfast): after ${quote(verb)} it takes no article, “tomar café da manhã” is “have breakfast”.`;
    takeNoun(index, meal);
    index += meal.length;
    if (!adjuncts()) return fail();
    return done();
  }
  if (info.infinitive === 'falar' && ['rápido', 'devagar'].includes(next)) {
    explanations[index] = `${quote(word(index))} (${next === 'rápido' ? 'fast' : 'slowly'}) comes after the verb.`;
    index += 1;
    return done();
  }
  if (info.infinitive === 'jogar' && SPORTS.has(next)) {
    explanations[index] = `${quote(word(index))} is a sport: after “jogar” Portuguese names it with no article.`;
    index += 1;
    relate(verbIndex, index, `${quote(span(verbIndex, index))}: jogar + the sport.`);
    return done();
  }
  if (info.infinitive === 'custar' || info.infinitive === 'pagar') {
    const start = index;
    const amount = quantity();
    if (!amount || !/dólar/i.test(amount)) return fail();
    relate(verbIndex, index, `The amount comes right after ${quote(verb)}: ${quote(span(start, index))}.`);
    return done();
  }
  // Any other verb: what (a thing, a food, a time), then where, when and how.
  const start = index;
  if (index < tokens.length && !attempt(timePhrase) && !attempt(dayPart) && !['para', 'até', 'ao', 'à', 'no', 'na', 'de', 'sobre', 'embaixo'].includes(next)) {
    if (!items()) return fail();
    relate(verbIndex, index, `What comes right after the verb: ${quote(span(start, index))}.`);
  }
  if (!adjuncts()) return fail();
  return done();
}

/** The same plan shape as the English construction teacher, for Portuguese cards. */
export function portugueseConstructionPlan(card: LessonCard) {
  const ids = card.correct_option_ids || [];
  const labels = ids.map(id => card.options.find(option => option.id === id)?.label || '');
  const tokenSlots: number[] = [];
  let slot = 0;
  let tokenCount = 0;
  const target = card.prompt.replace(/\[blank\]|\{blank\}/gi, '___').split(/(_{2,})/).map(part => {
    if (/^_{2,}$/.test(part)) {
      tokenSlots.push(tokenCount);
      const label = labels[slot++] || '';
      tokenCount += portugueseWords(label).length;
      return label;
    }
    tokenCount += portugueseWords(part).length;
    return part;
  }).join('');
  const plans = (target.match(/[^.!?,]+[.!?,]?/g) || []).map(teachClause);
  const explanations = plans.flatMap(plan => plan.explanations);
  let offset = 0;
  const relations = plans.flatMap(plan => {
    const result = plan.relations.map(relation => ({ ...relation, start: relation.start + offset, end: relation.end + offset }));
    offset += plan.explanations.length;
    return result;
  });
  const sameWords = (left: string, right: string) => portugueseWords(left).map(key).join(' ') === portugueseWords(right).map(key).join(' ');
  return {
    target,
    labels,
    tokenSlots,
    relations,
    explanations: tokenSlots.map(index => explanations[index] || ''),
    supported: slot === ids.length && labels.every(Boolean) && plans.length > 0 && plans.every(plan => plan.supported)
      && (!card.answer_audio_text || sameWords(target, card.answer_audio_text)),
  };
}

// One person against more than one: the verb is the only difference.
const NUMBER_PAIRS: Record<string, string> = { é: 'são', está: 'estão', tem: 'têm', sentado: 'sentados' };
// Who or what someone is (ser) against how someone is or what someone is doing (estar).
const SER_ESTAR: Record<string, string> = { é: 'está', são: 'estão', está: 'é', estão: 'são' };
const SER = new Set(['sou', 'é', 'somos', 'são']);

/** Choice feedback for Portuguese cards: the answer, its English meaning, and the
 * one contrast that separates it from the choice picked, when there is one. */
export function portugueseChoiceHint(card: LessonCard, selectedId?: string | null): string {
  const correct = card.options.find(option => option.id === card.correct_option_id);
  const wrong = card.options.find(option => option.id === selectedId);
  const answer = (card.answer_audio_text || correct?.label || card.audio_text || '').trim().replace(/[.!?]+$/, '');
  const meaning = (card.spanish_translation || '').trim().replace(/[.!?]+$/, '');
  const lead = /listen/i.test(card.stage) ? 'You heard' : 'The answer is';
  const base = `${lead} ${quote(answer)}${meaning ? `: ${meaning}` : ''}.`;
  const right = portugueseWords(correct?.label || '').map(key);
  const chosen = portugueseWords(wrong?.label || '').map(key);
  // The same sentence with or without "não": doing it against not doing it.
  const withoutNo = (words: string[]) => words.filter(word => word !== 'não').join(' ');
  if (right.length && chosen.length && Math.abs(right.length - chosen.length) === 1 && withoutNo(right) === withoutNo(chosen)) {
    return `${base} “não” before the verb means “not”.`;
  }
  if (!right.length || right.length !== chosen.length) return base;
  const differences = right.map((word, index) => [word, chosen[index]]).filter(([a, b]) => a !== b);
  if (differences.length === 1) {
    const [expected, picked] = differences[0];
    if (SER_ESTAR[expected] === picked) {
      const ser = SER.has(expected) ? expected : picked;
      return `${base} ${quote(ser)} says who or what someone is; ${quote(SER_ESTAR[ser])} says how someone is or what someone is doing.`;
    }
    const singular = NUMBER_PAIRS[expected] ? expected : NUMBER_PAIRS[picked] ? picked : '';
    if (singular && (NUMBER_PAIRS[singular] === expected || NUMBER_PAIRS[singular] === picked)) {
      return `${base} ${quote(singular)} is for one person or thing; ${quote(NUMBER_PAIRS[singular])} is for more than one.`;
    }
  }
  return base;
}
