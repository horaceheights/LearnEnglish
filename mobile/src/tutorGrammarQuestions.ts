import type { TutorHelpLanguage, TutorMessage } from './lessonTutor';

// Follow-up questions about the grammar words a tutor reply just used (user request
// 2027-01-01), so a learner who never studied grammar can ask "What is an article?".
// Matched on the device from the visible replies: no extra model call and nothing
// about the card that the learner has not already read. No runtime imports.
type Term = Record<TutorHelpLanguage, readonly [question: string, words: string]>;

// Combined terms come first: their words are then not counted again for the shorter term.
const TERMS: readonly Term[] = [
  { en: ['What is the dative plural?', 'dative plural|plural dative'], es: ['¿Qué es el dativo plural?', 'dativo plural|plural dativo'],
    de: ['Was ist der Dativ Plural?', 'dativ[ -]plural|plural im dativ'], fr: ['Qu’est-ce que le datif pluriel ?', 'datif pluriel|pluriel datif'] },
  { en: ['What is a possessive?', 'possessives?(?: (?:pronouns?|adjectives?|articles?))?'], es: ['¿Qué es un posesivo?', '(?:pronombres? |adjetivos? )?posesiv[oa]s?'],
    de: ['Was ist ein Possessivartikel?', 'possessiv[a-zß-ÿ]*'], fr: ['Qu’est-ce qu’un possessif ?', '(?:pronoms? |adjectifs? |déterminants? )?possessi(?:fs?|ves?)'] },
  { en: ['What is a reflexive verb?', 'reflexive(?: verbs?| pronouns?)?'], es: ['¿Qué es un verbo reflexivo?', '(?:verbos? |pronombres? )?reflexiv[oa]s?'],
    de: ['Was ist ein reflexives Verb?', 'reflexiv[a-zß-ÿ]*(?: verb(?:en|s)?)?'], fr: ['Qu’est-ce qu’un verbe réfléchi ?', '(?:verbes? |pronoms? )?(?:réfléchis?|pronomina(?:l|ux))'] },
  { en: ['What is an auxiliary verb?', '(?:auxiliary|helping)(?: verbs?)?|auxiliaries'], es: ['¿Qué es un verbo auxiliar?', '(?:verbos? )?auxiliar(?:es)?'],
    de: ['Was ist ein Hilfsverb?', 'hilfsverb(?:en|s)?'], fr: ['Qu’est-ce qu’un verbe auxiliaire ?', '(?:verbes? )?auxiliaires?'] },
  { en: ['What is a modal verb?', 'modal(?: verbs?)?|modals'], es: ['¿Qué es un verbo modal?', '(?:verbos? )?modal(?:es)?'],
    de: ['Was ist ein Modalverb?', 'modalverb(?:en|s)?'], fr: ['Qu’est-ce qu’un verbe modal ?', '(?:verbes? )?moda(?:l|ux)'] },
  { en: ['What is an article?', 'articles?'], es: ['¿Qué es un artículo?', 'artículos?'],
    de: ['Was ist ein Artikel?', 'artikeln?|artikels'], fr: ['Qu’est-ce qu’un article ?', 'articles?'] },
  { en: ['What is a preposition?', 'prepositions?'], es: ['¿Qué es una preposición?', 'preposici(?:ón|ones)'],
    de: ['Was ist eine Präposition?', 'präposition(?:en)?'], fr: ['Qu’est-ce qu’une préposition ?', 'prépositions?'] },
  { en: ['What is the plural?', 'plurals?'], es: ['¿Qué es el plural?', 'plural(?:es)?'],
    de: ['Was ist der Plural?', 'plural[a-zß-ÿ]*|mehrzahl'], fr: ['Qu’est-ce que le pluriel ?', 'pluriel(?:s|les?)?'] },
  { en: ['What is the singular?', 'singular'], es: ['¿Qué es el singular?', 'singular(?:es)?'],
    de: ['Was ist der Singular?', 'singular[a-zß-ÿ]*|einzahl'], fr: ['Qu’est-ce que le singulier ?', 'singuli(?:ers?|ères?)'] },
  { en: ['What is a noun?', 'nouns?'], es: ['¿Qué es un sustantivo?', 'sustantivos?'],
    de: ['Was ist ein Nomen?', 'nomen|substantiv(?:e|en|s)?'], fr: ['Qu’est-ce qu’un nom ?', 'noms? (?:communs?|masculins?|féminins?|neutres?|pluriels?|singuliers?)|substantifs?'] },
  { en: ['What is a pronoun?', 'pronouns?'], es: ['¿Qué es un pronombre?', 'pronombres?'],
    de: ['Was ist ein Pronomen?', '(?:personal)?pronomen'], fr: ['Qu’est-ce qu’un pronom ?', 'pronoms?'] },
  { en: ['What is a verb?', 'verbs?'], es: ['¿Qué es un verbo?', 'verbos?'],
    de: ['Was ist ein Verb?', 'verb(?:en|s)?'], fr: ['Qu’est-ce qu’un verbe ?', 'verbes?'] },
  { en: ['What is the subject?', 'subjects?'], es: ['¿Qué es el sujeto?', 'sujetos?'],
    de: ['Was ist das Subjekt?', 'subjekt(?:e|en|s)?'], fr: ['Qu’est-ce que le sujet ?', 'sujets?'] },
  // "object" alone can be a thing in the photo, so only the grammar phrase counts.
  { en: ['What is an object in a sentence?', '(?:direct|indirect) objects?'], es: ['¿Qué es el objeto de la frase?', '(?:objeto|complemento)s? (?:in)?directos?'],
    de: ['Was ist ein Objekt im Satz?', '(?:akkusativ|dativ)objekt(?:e|en|s)?|(?:in)?direkte[nrsm]? objekt(?:e|en|s)?'], fr: ['Qu’est-ce qu’un complément d’objet ?', 'compléments? d[’\']objet|objets? (?:in)?directs?'] },
  { en: ['What is the dative?', 'dative'], es: ['¿Qué es el dativo?', 'dativos?'],
    de: ['Was ist der Dativ?', 'dativ[a-zß-ÿ]*'], fr: ['Qu’est-ce que le datif ?', 'datifs?'] },
  { en: ['What is the accusative?', 'accusative'], es: ['¿Qué es el acusativo?', 'acusativos?'],
    de: ['Was ist der Akkusativ?', 'akkusativ[a-zß-ÿ]*'], fr: ['Qu’est-ce que l’accusatif ?', 'accusatifs?'] },
  { en: ['What is the nominative?', 'nominative'], es: ['¿Qué es el nominativo?', 'nominativos?'],
    de: ['Was ist der Nominativ?', 'nominativ[a-zß-ÿ]*'], fr: ['Qu’est-ce que le nominatif ?', 'nominatifs?'] },
  { en: ['What is the genitive?', 'genitive'], es: ['¿Qué es el genitivo?', 'genitivos?'],
    de: ['Was ist der Genitiv?', 'genitiv[a-zß-ÿ]*'], fr: ['Qu’est-ce que le génitif ?', 'génitifs?'] },
  { en: ['What is grammatical gender?', 'masculine|feminine|neuter|grammatical gender'], es: ['¿Qué es el género gramatical?', 'masculin[oa]s?|femenin[oa]s?|neutr[oa]s?|género gramatical'],
    de: ['Was ist das grammatische Geschlecht?', 'maskulin(?:e[nmrs]?|um)?|feminin(?:e[nmrs]?|um)?|neutr(?:al|um)|grammatische[ns]? geschlecht'], fr: ['Qu’est-ce que le genre grammatical ?', 'masculins?|féminins?|neutres?|genre grammatical'] },
  { en: ['What is an adjective?', 'adjectives?'], es: ['¿Qué es un adjetivo?', 'adjetivos?'],
    de: ['Was ist ein Adjektiv?', 'adjektiv(?:e|en|s)?'], fr: ['Qu’est-ce qu’un adjectif ?', 'adjectifs?'] },
  { en: ['What is an adverb?', 'adverbs?'], es: ['¿Qué es un adverbio?', 'adverbios?'],
    de: ['Was ist ein Adverb?', 'adverb(?:ien|s)?'], fr: ['Qu’est-ce qu’un adverbe ?', 'adverbes?'] },
  { en: ['What is a conjunction?', 'conjunctions?'], es: ['¿Qué es una conjunción?', 'conjunci(?:ón|ones)'],
    de: ['Was ist eine Konjunktion?', 'konjunktion(?:en)?'], fr: ['Qu’est-ce qu’une conjonction ?', 'conjonctions?'] },
  { en: ['What is the infinitive?', 'infinitives?'], es: ['¿Qué es el infinitivo?', 'infinitivos?'],
    de: ['Was ist der Infinitiv?', 'infinitiv[a-zß-ÿ]*'], fr: ['Qu’est-ce que l’infinitif ?', 'infinitifs?'] },
  { en: ['What is a participle?', 'participles?'], es: ['¿Qué es un participio?', 'participios?'],
    de: ['Was ist ein Partizip?', 'partizip(?:ien|s)?'], fr: ['Qu’est-ce qu’un participe ?', 'participes?'] },
  { en: ['What is a gerund?', 'gerunds?'], es: ['¿Qué es un gerundio?', 'gerundios?'],
    de: ['Was ist ein Gerundium?', 'gerundi(?:um|en|ums)'], fr: ['Qu’est-ce qu’un gérondif ?', 'gérondifs?'] },
  { en: ['What does conjugating a verb mean?', 'conjugat(?:e|es|ed|ion|ions|ing)'], es: ['¿Qué es conjugar un verbo?', 'conjugaci(?:ón|ones)|conjugar?|conjugad[oa]s?'],
    de: ['Was heißt „ein Verb konjugieren“?', 'konjugier(?:en|t|te|ten)|konjugation(?:en)?'], fr: ['Que veut dire « conjuguer un verbe » ?', 'conjugaisons?|conjugu(?:er|ée?s?|e)'] },
  { en: ['What is the imperative?', 'imperatives?'], es: ['¿Qué es el imperativo?', 'imperativos?'],
    de: ['Was ist der Imperativ?', 'imperativ[a-zß-ÿ]*'], fr: ['Qu’est-ce que l’impératif ?', 'impératifs?'] },
  { en: ['What is a contraction?', 'contractions?'], es: ['¿Qué es una contracción?', 'contracci(?:ón|ones)'],
    de: ['Was ist eine Kurzform?', 'kurzform(?:en)?'], fr: ['Qu’est-ce qu’une contraction ?', 'contractions?'] },
];
const LETTER = '[a-zß-öø-ÿ]';
/** Enough to choose from without burying the reply; asked ones make room for the next. */
export const MAX_GRAMMAR_QUESTIONS = 5;

function questionsIn(reply: string, language: TutorHelpLanguage): string[] {
  let text = ` ${reply.normalize('NFC').toLowerCase()} `;
  const found: { at: number; question: string }[] = [];
  for (const term of TERMS) {
    const [question, words] = term[language];
    let at = -1;
    // Keep the length, so positions still follow the reply's own order.
    text = text.replace(new RegExp(`(^|[^a-zß-öø-ÿ])(${words})(?!${LETTER})`, 'g'), (match: string, before: string, word: string, offset: number) => {
      if (at < 0) at = offset;
      return before + '#'.repeat(word.length);
    });
    if (at >= 0) found.push({ at, question });
  }
  return found.sort((a, b) => a.at - b.at).map(item => item.question);
}

/** Newest reply's terms first, then earlier ones still unasked. */
export function tutorGrammarQuestions(messages: readonly TutorMessage[], language: TutorHelpLanguage = 'es'): string[] {
  const asked = new Set(messages.filter(message => message.role === 'user').map(message => message.content));
  const questions = new Set<string>();
  for (const message of [...messages].reverse()) {
    if (message.role !== 'assistant') continue;
    for (const question of questionsIn(message.content, language)) if (!asked.has(question)) questions.add(question);
  }
  return [...questions].slice(0, MAX_GRAMMAR_QUESTIONS);
}
