import type { LessonCard } from './types';

// French course cards (target_language "fr") are for English speakers: their
// mistake explanations are English. Every word of a French construction must be a
// known word with a known role (article, noun and its gender, subject, verb,
// negation, describing word, place word…); the course-wide hint gate rejects a
// card with any other word, so no rule is invented for an unknown word. Elided
// forms (C'est, l'école, j'ai, n'est) are one tile and one word here.
const WORD = /[a-zà-öø-ÿœ]+(?:'[a-zà-öø-ÿœ]+)*/gi;
const frenchWords = (text: string) => text.match(WORD) || [];
const key = (word: string) => word.toLowerCase();
const set = (value: string) => new Set(value.trim().split(/\s+/));
const quote = (text: string) => `“${text}”`;

const MASCULINE = set(`
  garçon homme bébé frère père grand-père mari fils ami adulte chien chat oiseau lapin animal enfant
  bus vélo pont parc magasin hôpital restaurant livre stylo téléphone sac bureau cahier crayon papier numéro
  nom métier âge an mois jour week matin soir midi temps soleil vent ciel lac arbre cheval cochon mouton serpent lion
  singe éléphant ballon match sport foot tennis chapeau pull short pantalon manteau visage dos nez bras pied doigt orteil
  gant parapluie pain riz poisson poulet fromage sucre sel lait jus thé café sandwich gâteau verre fruit raisin prix dollar dîner déjeuner
  salon lit canapé mur sol toit jardin escalier ordinateur appartement bain anniversaire hiver été automne printemps
  train avion bateau taxi arrêt billet plan marché village musée cinéma hôtel aéroport supermarché bâtiment coin centre
  plat légume vêtement valise
  cuisinier serveur chauffeur chanteur policier ouvrier agriculteur infirmier mécanicien professeur médecin artiste élève
  mexicain canadien américain espagnol Mexique Canada
`);
const FEMININE = set(`
  fille femme mère sœur grand-mère amie personne famille
  voiture rue école maison chaise table classe salle couleur adresse année semaine heure journée nuit
  pluie neige fleur mer montagne plage rivière vache chanson guitare équipe musique télé photo
  tête bouche main jambe oreille dent chemise jupe robe veste écharpe chaussure chaussette botte
  pomme poire fraise banane orange tomate salade soupe viande eau tasse assiette bouteille nourriture boisson
  cuisine chambre lampe porte fenêtre clé toilettes
  gare banque bibliothèque pharmacie poste route ville terre compagnie aide valise
  serveuse chauffeuse chanteuse policière ouvrière agricultrice infirmière mécanicienne cuisinière professeure
  mexicaine canadienne américaine espagnole Espagne
`);
// Plural forms that are not the singular + s.
const IRREGULAR_PLURAL: Record<string, string> = { animaux: 'animal', yeux: 'œil', œufs: 'œuf', bébés: 'bébé', gâteaux: 'gâteau', bateaux: 'bateau', chapeaux: 'chapeau', manteaux: 'manteau' };
Object.assign(IRREGULAR_PLURAL, { 'états': 'état' });
MASCULINE.add('œil'); MASCULINE.add('œuf'); MASCULINE.add('état');

function nounKind(word: string): { gender: 'masculine' | 'feminine'; plural: boolean } | null {
  const w = key(word);
  for (const [plural, base] of [[false, w], [true, IRREGULAR_PLURAL[w]], [true, w.endsWith('s') || w.endsWith('x') ? w.slice(0, -1) : '']] as [boolean, string][]) {
    if (!base) continue;
    if (MASCULINE.has(base)) return { gender: 'masculine', plural };
    if (FEMININE.has(base)) return { gender: 'feminine', plural };
  }
  // Nouns that are the same in the singular and the plural: le bras, le nez, le prix, le bus.
  return null;
}

const ARTICLES: Record<string, string> = {
  un: 'a, with a masculine noun', une: 'a, with a feminine noun', le: 'the, with a masculine noun', la: 'the, with a feminine noun',
  les: 'the, with more than one', des: 'some, with more than one', du: 'some (de + le), with a masculine noun', au: 'to or at the (à + le)',
  aux: 'to the (à + les)',
};
const SUBJECTS: Record<string, string> = {
  je: 'I', tu: 'you', il: 'he or it', elle: 'she or it', on: 'we (spoken French)', nous: 'we', vous: 'you, polite or more than one',
  ils: 'they', elles: 'they (all women or girls)',
};
const STRESSED = set('moi toi lui');
const POSSESSIVES: Record<string, string> = {
  mon: 'my', ma: 'my', mes: 'my', ton: 'your', ta: 'your', tes: 'your', son: 'his or her', sa: 'his or her', ses: 'his or her',
  notre: 'our', nos: 'our', votre: 'your', vos: 'your', leur: 'their', leurs: 'their',
};
const POSSESSIVE_KIND: Record<string, string> = {
  mon: 'masculine', ton: 'masculine', son: 'masculine', ma: 'feminine', ta: 'feminine', sa: 'feminine',
  mes: 'plural', tes: 'plural', ses: 'plural', nos: 'plural', vos: 'plural', leurs: 'plural', notre: 'singular', votre: 'singular', leur: 'singular',
};
const DEMONSTRATIVES = set('ce cette ces');
const VERBS = set(`
  est sont suis es sommes êtes ai as a avons avez ont
  mange mangent mangeons manger boit boivent lis lit lisent lire écris écrit écrivent court cours courent nage nagent
  bois dort dorment joue jouent joues jouer travaille travailles travaillent étudie étudies étudient parle parles parlent parlons
  cuisine cuisinent aime aimes aiment veux veut veulent voulez voudrais peux peut peuvent vais vas va vont aller allons
  viens vient viennent fais fait font faire prends prendre prend achète paie coûte trouve vois monte montent descend descends
  arrive part passe tourne traverse traverser arrête lave lavons brosse réveille habille ouvres fermes fermons ouvre ferme
  chante chantent danser dessiner peindre écouter regarder visitent conduis utilisent nettoient déjeunent comprends répète
  appelles appelle porte aider pleut neige tenez
`);
const NEGATION = set('ne pas');
const QUESTION_WORDS: Record<string, string> = {
  où: 'where', qui: 'who', comment: 'how', combien: 'how much or how many', quel: 'which or what', quelle: 'which or what',
  quoi: 'what', que: 'what',
};
const PREPOSITIONS: Record<string, string> = {
  à: 'to or at', de: 'of or from', dans: 'in', sur: 'on', sous: 'under', chez: 'at the home of', en: 'in or by', entre: 'between',
  près: 'near', loin: 'far', devant: 'in front of', pour: 'for', avec: 'with', après: 'after',
};
// Describing words: most follow the noun; these few common ones go before it.
const ADJECTIVES = set(`
  rouge rouges bleu bleue bleus bleues vert verte verts vertes jaune jaunes noir noire noirs noires blanc blanche blancs blanches
  gris grise rose roses marron orange violet violette
  grand grande grands grandes petit petite petits petites vieux vieille neuf neuve nouveau différent différente différents différentes
  pareil pareille cher chère chaud chaude froid froids froide doux bon bonne mauvais mauvaise
  fatigué fatiguée content contente triste malade fâché fâchée assis assise assises désolé désolée prochain prochaine
  mexicain mexicaine canadien canadienne américain américaine espagnol espagnole commercial
`);
const BEFORE_NOUN = set('grand grande grands grandes petit petite petits petites vieux vieille bon bonne mauvais mauvaise nouveau prochain prochaine');
const NUMBERS = set(`
  zéro un une deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize vingt trente quarante
  cinquante soixante cent
`);
const NAMES = set('ana luis sofia diego');
const PLACES_NAMED = set('mexique canada espagne unis');
const CONJUNCTIONS: Record<string, string> = { et: 'and', ou: 'or', mais: 'but', puis: 'then' };
const ADVERBS: Record<string, string> = {
  très: 'very', aussi: 'also', bien: 'well', beaucoup: 'a lot', ici: 'here', là: 'there', vite: 'fast', lentement: 'slowly',
  "aujourd'hui": 'today', "d'abord": 'first', enfin: 'finally', tout: 'all, as in tout droit', droit: 'straight', peu: 'a little',
  plus: 'more', y: 'there', voici: 'here is', voilà: 'there is', gauche: 'left', droite: 'right', côté: 'side', face: 'opposite',
  ensemble: 'together',
};
const PHRASE_WORDS: Record<string, string> = {
  oui: 'yes', non: 'no', merci: 'thank you', bonjour: 'hello', salut: 'hi', "s'il": 'please (s\'il te/vous plaît)', plaît: 'please',
  "d'accord": 'OK', besoin: 'need, as in avoir besoin de', faim: 'hunger, as in avoir faim', soif: 'thirst, as in avoir soif',
  peur: 'fear, as in avoir peur', ans: 'years, for an age', heure: 'hour, for the time', heures: 'hours, for the time', ça: 'that or it',
  excuse: 'excuse', end: 'week-end', week: 'week-end', états: 'States', pied: 'foot, as in à pied',
};
// Days and months take no capital in French.
const DAYS_MONTHS = set(`lundi mardi mercredi jeudi vendredi samedi dimanche janvier février mars avril mai juin juillet août
  septembre octobre novembre décembre`);
const OBJECT_PRONOUNS: Record<string, string> = { me: 'me or myself', te: 'you or yourself', se: 'himself or herself', toi: 'you', moi: 'me' };

// The role of one word, in English, or '' when the word is not known.
function role(word: string, previous = ''): string {
  const w = key(word);
  const p = key(previous);
  // After an article or a possessive, la cuisine / la porte / la neige are nouns, not verbs.
  const nounSlot = Boolean(ARTICLES[p] || POSSESSIVES[p] || DEMONSTRATIVES.has(p) || NUMBERS.has(p));
  const asNoun = nounSlot ? nounKind(w) : null;
  if (asNoun) return `${quote(word)} is a ${asNoun.gender} noun${asNoun.plural ? ' (more than one)' : ''}`;
  if (ADVERBS[w]) return `${quote(word)} means ${ADVERBS[w]}`;
  if (PHRASE_WORDS[w]) return `${quote(word)} means ${PHRASE_WORDS[w]}`;
  if (['te', 'vous'].includes(w) && p === "s'il") return `${quote(word)} is part of s'il ${w} plaît (please)`;
  // The t of va-t-il is only there to join two vowels.
  if (w === 't') return `${quote(word)} only joins two vowel sounds, as in va-t-il`;
  const elision = /^(c|j|l|d|n|m|t|s|qu)'(.+)$/.exec(w);
  if (elision) {
    const [, head, rest] = elision;
    const full: Record<string, string> = { c: 'ce', j: 'je', l: 'le or la', d: 'de', n: 'ne', m: 'me', t: 'te', s: 'se', qu: 'que' };
    if (!role(rest) && !(head === 'l' && nounKind(rest))) return '';
    return `${quote(word)} is ${quote(full[head])} + ${quote(rest)}: it becomes ${head}' before a vowel`;
  }
  if (ARTICLES[w]) return `${quote(word)} means ${ARTICLES[w]}`;
  if (SUBJECTS[w]) return `${quote(word)} (${SUBJECTS[w]}) says who does it`;
  if (POSSESSIVES[w]) return `${quote(word)} means ${POSSESSIVES[w]} and agrees with the thing owned (${POSSESSIVE_KIND[w]})`;
  if (DEMONSTRATIVES.has(w)) return `${quote(word)} means this or that`;
  if (NEGATION.has(w)) return w === 'ne' ? `${quote(word)} goes before the verb, and “pas” after it: ne … pas means “not”` : `${quote(word)} goes right after the verb: ne … pas means “not”`;
  if (QUESTION_WORDS[w]) return `${quote(word)} (${QUESTION_WORDS[w]}) asks the question`;
  if (NUMBERS.has(w)) return `${quote(word)} is the number`;
  if (VERBS.has(w)) return `${quote(word)} is the verb`;
  if (NAMES.has(w) || PLACES_NAMED.has(w)) return `${quote(word)} is a name`;
  if (ADJECTIVES.has(w)) return `${quote(word)} describes someone or something and agrees with it`;
  if (DAYS_MONTHS.has(w)) return `${quote(word)} is a day or month, written without a capital`;
  const noun = nounKind(w);
  if (noun) return `${quote(word)} is a ${noun.gender} noun${noun.plural ? ' (more than one)' : ''}`;
  if (['bras', 'nez', 'prix', 'bus', 'dos', 'temps', 'mois', 'jus', 'riz', 'short', 'foot', 'tennis', 'parents', 'légumes', 'vêtements', 'fruits', 'toilettes', 'photos', 'enfants', 'gens', 'nuages', 'cheveux', 'fois', 'oranges', 'sport', 'thé', 'café', 'pantalon', 'pull'].includes(w)) return `${quote(word)} is a noun`;
  if (PREPOSITIONS[w]) return `${quote(word)} (${PREPOSITIONS[w]}) comes before the place or thing it links`;
  if (CONJUNCTIONS[w]) return `${quote(word)} means ${CONJUNCTIONS[w]}`;
  if (ADVERBS[w]) return `${quote(word)} means ${ADVERBS[w]}`;
  if (PHRASE_WORDS[w]) return `${quote(word)} means ${PHRASE_WORDS[w]}`;
  if (OBJECT_PRONOUNS[w] || STRESSED.has(w)) return `${quote(word)} means ${OBJECT_PRONOUNS[w] || 'him'}`;
  return '';
}

// Where a word sits, said against its neighbours: what it follows or comes before.
function position(words: string[], index: number): string {
  const w = key(words[index]);
  const next = words[index + 1];
  const prev = words[index - 1];
  if (NEGATION.has(w) && w === 'pas' && prev) return `, so it comes after ${quote(prev)}`;
  if (index === 0) return ', so it starts the sentence';
  if ((ARTICLES[w] || POSSESSIVES[w] || DEMONSTRATIVES.has(w) || BEFORE_NOUN.has(w) || NUMBERS.has(w)) && next && nounKind(next)) {
    return `, so it comes before ${quote(next)}`;
  }
  if (ADJECTIVES.has(w) && prev && nounKind(prev)) return `; French puts it after the noun ${quote(prev)}`;
  if (SUBJECTS[w] && next) return `, so it comes before the verb ${quote(next)}`;
  return prev ? `, so it comes after ${quote(prev)}` : '';
}

function explain(words: string[]): { explanations: string[]; supported: boolean } {
  const explanations = words.map((word, index) => {
    const what = role(word, words[index - 1]);
    return what ? `${what}${position(words, index)}.` : '';
  });
  return { explanations, supported: words.length > 0 && explanations.every(Boolean) };
}

/** The same plan shape as the English construction teacher, for French cards. */
export function frenchConstructionPlan(card: LessonCard) {
  const ids = card.correct_option_ids || [];
  const labels = ids.map(id => card.options.find(option => option.id === id)?.label || '');
  const tokenSlots: number[] = [];
  let slot = 0;
  let tokenCount = 0;
  const target = card.prompt.replace(/\[blank\]|\{blank\}/gi, '___').split(/(_{2,})/).map(part => {
    if (/^_{2,}$/.test(part)) {
      tokenSlots.push(tokenCount);
      const label = labels[slot++] || '';
      tokenCount += frenchWords(label).length;
      return label;
    }
    tokenCount += frenchWords(part).length;
    return part;
  }).join('');
  const words = frenchWords(target);
  const plan = explain(words);
  const relations: { start: number; end: number; explanation: string }[] = [];
  words.forEach((word, index) => {
    const next = words[index + 1];
    if (next && (ARTICLES[key(word)] || POSSESSIVES[key(word)]) && nounKind(next)) {
      relations.push({ start: index, end: index + 2, explanation: `${quote(word)} goes with ${quote(next)}: ${quote(`${word} ${next}`)}.` });
    }
    if (key(word) === 'ne' && words[index + 2] && key(words[index + 2]) === 'pas') {
      relations.push({ start: index, end: index + 3, explanation: `ne … pas goes around the verb: ${quote(words.slice(index, index + 3).join(' '))}.` });
    }
  });
  const sameWords = (left: string, right: string) => frenchWords(left).map(key).join(' ') === frenchWords(right).map(key).join(' ');
  return {
    target,
    labels,
    tokenSlots,
    relations,
    explanations: tokenSlots.map(index => plan.explanations[index] || ''),
    supported: slot === ids.length && labels.every(Boolean) && plan.supported
      && (!card.answer_audio_text || sameWords(target, card.answer_audio_text)),
  };
}

/** Choice feedback for French cards: the answer, its English meaning, and the
 * one contrast that separates it from the choice picked, when there is one. */
export function frenchChoiceHint(card: LessonCard, selectedId?: string | null): string {
  const correct = card.options.find(option => option.id === card.correct_option_id);
  const wrong = card.options.find(option => option.id === selectedId);
  const answer = (card.answer_audio_text || correct?.label || card.audio_text || '').trim().replace(/[.!?]+$/, '');
  const meaning = (card.spanish_translation || '').trim().replace(/[.!?]+$/, '');
  const lead = /listen/i.test(card.stage) ? 'You heard' : 'The answer is';
  const base = `${lead} ${quote(answer)}${meaning ? `: ${meaning}` : ''}.`;
  const right = frenchWords(correct?.label || '').map(key);
  const chosen = frenchWords(wrong?.label || '').map(key);
  // The same sentence with or without ne … pas: doing it against not doing it.
  const withoutNot = (words: string[]) => words.filter(word => word !== 'ne' && word !== 'pas' && !word.startsWith("n'")).join(' ');
  if (right.length && chosen.length && right.length !== chosen.length && withoutNot(right) === withoutNot(chosen)) {
    return `${base} ne … pas around the verb means “not”.`;
  }
  if (!right.length || right.length !== chosen.length) return base;
  const differences = right.map((word, index) => [word, chosen[index]]).filter(([a, b]) => a !== b);
  if (differences.length === 1) {
    const [expected, picked] = differences[0];
    const pair = [expected, picked].sort().join(' ');
    if (['il ils', 'elle elles', 'le les', 'la les', 'un des', 'une des', 'est sont'].includes(pair)) {
      const one = ['il', 'elle', 'le', 'la', 'un', 'une', 'est'].includes(expected) ? expected : picked;
      const many = one === expected ? picked : expected;
      return `${base} ${quote(one)} is for one; ${quote(many)} is for more than one.`;
    }
    if (['le la', 'un une', 'il elle', 'ils elles', 'mon ma', 'ton ta', 'son sa'].includes(pair)) {
      return `${base} ${quote(expected)} matches the noun's gender here.`;
    }
  }
  return base;
}
