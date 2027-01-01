// Written by scripts/build_section_host_voice.py from scripts/section_host_lines.json. Do not edit by hand.
import type { AudioSource } from 'expo-audio';

import type { UiLanguage } from './uiText';

/** `{...}` marks words of the studied language; `starts` holds the second each space-separated word begins. */
export type SectionHostVoice = { text: string; starts: readonly number[]; end: number; audio: AudioSource };
export type SectionHostStage = 'Learn' | 'Recognize' | 'Listen' | 'Speak' | 'Use';
type SectionHostSet = Readonly<Record<SectionHostStage, SectionHostVoice>>;

export const GENERAL_SECTION_VOICES: Readonly<Record<UiLanguage, SectionHostSet>> = {
  "es": {
    Learn: { text: "¡Vamos a iniciar con el nuevo vocabulario! Pon atención a la imagen y a la traducción para saber qué significa.", starts: [0.16, 0.51, 0.56, 1.04, 1.24, 1.4, 1.84, 2.88, 3.04, 3.48, 3.56, 3.84, 4.16, 4.24, 4.29, 4.4, 5.16, 5.41, 5.76, 6.04], end: 6.8, audio: require('../assets/section-host/es-learn-v1.mp3') },
    Recognize: { text: "Espero que hayas captado el vocabulario. Ahora vamos a repasarlo eligiendo la opción correcta. Si tienes dudas, siempre puedes ver la traducción.", starts: [0.16, 0.48, 0.64, 1.04, 1.4, 1.52, 2.56, 3.04, 3.32, 3.44, 3.96, 4.48, 4.56, 5.08, 5.76, 5.92, 6.2, 6.8, 7.25, 7.6, 7.72, 7.84], end: 8.64, audio: require('../assets/section-host/es-recognize-v1.mp3') },
    Listen: { text: "¡Muy bien! Ahora vamos a entrenar el oído. Escucha con atención y elige la respuesta correcta. Toca la bocina para repetir.", starts: [0.16, 0.48, 1.44, 2.0, 2.28, 2.4, 2.8, 2.96, 3.76, 4.2, 4.32, 4.96, 5.12, 5.48, 5.6, 6.16, 7.12, 7.36, 7.48, 7.92, 8.16], end: 8.88, audio: require('../assets/section-host/es-listen-v1.mp3') },
    Speak: { text: "Ya entrenaste el oído, ¡ahora te toca hablar! Escucha el ejemplo y repítelo en voz alta. Vamos a usar el micrófono, así que busca un lugar tranquilo.", starts: [0.16, 0.32, 0.84, 0.92, 1.6, 2.08, 2.28, 2.56, 3.36, 3.72, 3.84, 4.36, 4.48, 5.0, 5.12, 5.36, 6.08, 6.28, 6.36, 6.6, 6.76, 7.48, 7.68, 8.0, 8.36, 8.44, 8.84], end: 9.52, audio: require('../assets/section-host/es-speak-v1.mp3') },
    Use: { text: "¡Ya casi terminamos! Ahora completa las frases poniendo cada palabra en su lugar. Si te equivocas, puedes intentarlo otra vez.", starts: [0.07, 0.32, 0.72, 1.92, 2.32, 2.72, 2.88, 3.36, 3.92, 4.24, 4.6, 4.72, 4.84, 5.52, 5.68, 5.76, 6.56, 6.96, 7.44, 7.76], end: 8.16, audio: require('../assets/section-host/es-use-v1.mp3') },
  },
  "en": {
    Learn: { text: "Let’s start with the new words! Watch the picture and the translation to find out what they mean.", starts: [0.16, 0.52, 0.72, 0.84, 0.96, 1.12, 2.08, 2.4, 2.48, 2.96, 3.16, 3.28, 4.0, 4.16, 4.4, 4.52, 4.64, 5.0], end: 5.44, audio: require('../assets/section-host/en-learn-v1.mp3') },
    Recognize: { text: "I hope you caught the new words. Now let’s review them by choosing the right answer. If you’re not sure, you can always see the translation.", starts: [0.08, 0.32, 0.48, 0.68, 0.84, 0.96, 1.12, 1.92, 2.16, 2.48, 2.72, 2.88, 3.12, 3.52, 3.68, 3.92, 4.72, 4.83, 4.96, 5.2, 5.68, 5.84, 6.0, 6.4, 6.52, 6.64], end: 7.52, audio: require('../assets/section-host/en-recognize-v1.mp3') },
    Listen: { text: "Great job! Now let’s train your ear. Listen carefully and choose the right answer. Tap the speaker to hear it again.", starts: [0.08, 0.56, 1.44, 1.68, 2.08, 2.36, 2.56, 3.28, 3.72, 4.28, 4.48, 4.8, 5.08, 5.28, 6.08, 6.32, 6.4, 6.88, 7.04, 7.16, 7.4], end: 7.76, audio: require('../assets/section-host/en-listen-v1.mp3') },
    Speak: { text: "You trained your ear, now it’s your turn to speak! Listen to the example and repeat it out loud. We’ll use the microphone, so find a quiet place.", starts: [0.16, 0.32, 0.64, 0.8, 1.44, 1.64, 1.96, 2.2, 2.4, 2.52, 3.36, 3.64, 3.76, 4.08, 4.4, 4.56, 4.96, 5.12, 5.44, 6.0, 6.24, 6.36, 6.48, 7.12, 7.44, 7.68, 7.89, 8.2], end: 8.64, audio: require('../assets/section-host/en-speak-v1.mp3') },
    Use: { text: "We’re almost done! Now complete the sentences by putting each word in its place. If you make a mistake, you can try again.", starts: [0.08, 0.32, 0.72, 1.52, 1.88, 2.16, 2.36, 2.96, 3.12, 3.52, 3.76, 4.12, 4.28, 4.76, 5.23, 5.32, 5.44, 5.55, 5.6, 6.24, 6.4, 6.56, 6.72], end: 7.36, audio: require('../assets/section-host/en-use-v1.mp3') },
  },
  "de": {
    Learn: { text: "Los geht’s mit den neuen Wörtern! Achte auf das Bild und die Übersetzung, dann weißt du, was sie bedeuten.", starts: [0.16, 0.48, 0.8, 0.96, 1.08, 1.4, 2.32, 2.64, 2.84, 3.0, 3.28, 3.4, 3.52, 4.32, 4.64, 4.84, 4.96, 5.12, 5.28], end: 6.0, audio: require('../assets/section-host/de-learn-v1.mp3') },
    Recognize: { text: "Ich hoffe, du hast dir die neuen Wörter gemerkt. Jetzt wiederholen wir sie: Wähle die richtige Antwort. Wenn du unsicher bist, kannst du immer die Übersetzung ansehen.", starts: [0.08, 0.36, 0.56, 0.72, 0.92, 1.04, 1.16, 1.4, 1.8, 2.56, 2.88, 3.36, 3.52, 4.16, 4.56, 4.72, 5.2, 6.08, 6.24, 6.4, 6.93, 7.28, 7.6, 7.76, 8.04, 8.16, 8.8], end: 9.44, audio: require('../assets/section-host/de-recognize-v1.mp3') },
    Listen: { text: "Sehr gut! Jetzt trainieren wir dein Gehör. Hör genau zu und wähle die richtige Antwort. Tippe auf den Lautsprecher, um es noch einmal zu hören.", starts: [0.24, 0.56, 1.36, 1.8, 2.16, 2.28, 2.48, 3.28, 3.52, 4.08, 4.44, 4.61, 4.88, 5.16, 5.52, 6.4, 6.72, 6.88, 7.0, 7.65, 7.76, 8.0, 8.16, 8.48, 8.67], end: 9.12, audio: require('../assets/section-host/de-listen-v1.mp3') },
    Speak: { text: "Dein Gehör ist trainiert, jetzt bist du dran! Hör dir das Beispiel an und sprich es laut nach. Wir benutzen das Mikrofon, also such dir einen ruhigen Ort.", starts: [0.16, 0.32, 0.8, 1.04, 1.68, 2.0, 2.32, 2.48, 3.2, 3.36, 3.52, 3.68, 4.16, 4.4, 4.56, 4.8, 5.04, 5.4, 6.08, 6.24, 6.64, 6.76, 7.68, 8.28, 8.48, 8.64, 8.88, 9.36], end: 9.84, audio: require('../assets/section-host/de-speak-v1.mp3') },
    Use: { text: "Gleich geschafft! Jetzt ergänze die Sätze und setze jedes Wort an seinen Platz. Wenn du einen Fehler machst, kannst du es noch einmal versuchen.", starts: [0.08, 0.56, 1.52, 1.84, 2.32, 2.53, 2.88, 3.04, 3.4, 3.76, 4.0, 4.12, 4.44, 5.23, 5.32, 5.44, 5.64, 6.04, 6.4, 6.6, 6.72, 6.88, 7.04, 7.4], end: 8.08, audio: require('../assets/section-host/de-use-v1.mp3') },
  },
  "fr": {
    Learn: { text: "C’est parti pour le nouveau vocabulaire ! Regarde bien l’image et la traduction pour savoir ce que les mots veulent dire.", starts: [0.16, 0.44, 0.8, 0.92, 1.12, 1.52, 2.48, 2.88, 3.07, 3.56, 3.68, 3.88, 4.4, 4.64, 4.92, 5.04, 5.2, 5.33, 5.49, 5.68], end: 6.32, audio: require('../assets/section-host/fr-learn-v1.mp3') },
    Recognize: { text: "J’espère que tu as retenu les nouveaux mots. Maintenant, on les révise. Choisis la bonne réponse. Si tu hésites, tu peux toujours voir la traduction.", starts: [0.16, 0.6, 0.68, 0.8, 0.96, 1.2, 1.33, 1.56, 2.24, 2.69, 2.8, 2.96, 3.68, 4.16, 4.28, 4.48, 5.2, 5.36, 5.49, 6.05, 6.12, 6.4, 6.72, 6.84, 6.96], end: 7.6, audio: require('../assets/section-host/fr-recognize-v1.mp3') },
    Listen: { text: "Très bien ! Maintenant, on entraîne ton oreille. Écoute bien et choisis la bonne réponse. Touche le haut-parleur pour réécouter.", starts: [0.15, 0.32, 1.04, 1.6, 1.84, 2.32, 2.52, 3.28, 3.71, 4.0, 4.24, 4.56, 4.76, 4.96, 5.89, 6.12, 6.21, 6.8, 6.96], end: 7.76, audio: require('../assets/section-host/fr-listen-v1.mp3') },
    Speak: { text: "Tu as entraîné ton oreille, maintenant à toi de parler ! Écoute l’exemple et répète-le à voix haute. On va utiliser le micro, alors trouve un endroit calme.", starts: [0.08, 0.16, 0.32, 0.68, 0.8, 1.44, 1.92, 2.03, 2.12, 2.24, 2.96, 3.24, 3.84, 4.0, 4.48, 4.61, 4.91, 5.39, 5.48, 5.64, 5.96, 6.24, 6.56, 7.0, 7.16, 7.28, 7.64], end: 8.08, audio: require('../assets/section-host/fr-speak-v1.mp3') },
    Use: { text: "On a presque fini ! Maintenant, complète les phrases en mettant chaque mot à sa place. Si tu te trompes, tu peux réessayer.", starts: [0.08, 0.24, 0.4, 0.88, 1.84, 2.48, 2.88, 3.0, 3.32, 3.44, 3.84, 4.16, 4.32, 4.4, 4.92, 5.36, 5.48, 5.6, 5.76, 6.35, 6.43, 6.56], end: 7.44, audio: require('../assets/section-host/fr-use-v1.mp3') },
  },
};

/** Spanish-help messages about one lesson's own words (Unit 1 pilot, user decision 2026-12-25). */
export const LESSON_SECTION_VOICES: Readonly<Record<string, SectionHostSet>> = {
  "lesson-1-people-actions": {
    Learn: { text: "¡Hola! Hoy vas a conocer a cuatro personas: {boy}, {girl}, {man} y {woman}. Tú solo mira la imagen, lee la traducción y escucha.", starts: [0.41, 0.88, 1.12, 1.24, 1.36, 1.84, 2.08, 2.48, 3.52, 4.24, 4.96, 5.44, 5.6, 6.4, 6.56, 6.88, 7.12, 7.2, 8.0, 8.24, 8.32, 9.2, 9.28], end: 10.0, audio: require('../assets/section-host/lesson-1-people-actions-learn-v1.mp3') },
    Recognize: { text: "¡Bien! Ya conociste al niño, la niña, el hombre y la mujer. ¿Se te escapó alguna palabra? No te preocupes: las vas a ver muchas veces más. Ahora elige la opción correcta.", starts: [0.5, 0.96, 1.12, 1.68, 1.88, 2.32, 2.48, 3.04, 3.2, 3.56, 3.64, 3.76, 4.48, 4.64, 4.72, 5.04, 5.36, 6.16, 6.32, 6.56, 7.39, 7.52, 7.63, 7.68, 8.08, 8.48, 8.76, 9.44, 10.0, 10.36, 10.52, 11.0], end: 11.44, audio: require('../assets/section-host/lesson-1-people-actions-recognize-v1.mp3') },
    Listen: { text: "Ya reconoces {he is a boy} y {she is a girl}. Ahora escucha y elige. ¿Tienes una duda? Toca el botón de IA: es tu tutor, y te explica cada tarjeta.", starts: [0.08, 0.24, 0.96, 1.2, 1.32, 1.44, 1.92, 2.16, 2.4, 2.53, 2.64, 3.52, 4.0, 4.64, 4.96, 5.6, 5.92, 6.12, 6.8, 7.0, 7.16, 7.44, 7.68, 8.24, 8.4, 8.52, 9.04, 9.12, 9.32, 9.84, 10.16], end: 10.88, audio: require('../assets/section-host/lesson-1-people-actions-listen-v1.mp3') },
    Speak: { text: "Ahora te toca hablar, con el micrófono. No tiene que salir perfecto: esto no es una carrera corta, es un maratón. Escucha y repite en voz alta.", starts: [0.08, 0.4, 0.56, 0.8, 1.36, 1.52, 1.72, 2.64, 2.8, 3.08, 3.2, 3.68, 4.32, 4.64, 4.88, 5.12, 5.24, 5.64, 6.16, 6.4, 6.56, 7.52, 8.12, 8.24, 8.72, 8.88, 9.04], end: 9.6, audio: require('../assets/section-host/lesson-1-people-actions-speak-v1.mp3') },
    Use: { text: "¡Ya dijiste frases completas! Para terminar, ármalas tú, palabra por palabra. Recuerda: {he} es para él, y {she} es para ella.", starts: [0.08, 0.28, 0.8, 1.2, 2.48, 2.72, 3.44, 3.88, 4.24, 4.8, 5.0, 5.76, 6.72, 6.96, 7.24, 7.44, 7.92, 8.32, 8.64, 8.88, 9.04], end: 9.6, audio: require('../assets/section-host/lesson-1-people-actions-use-v1.mp3') },
  },
  "lesson-2-pronouns": {
    Learn: { text: "¡Aquí seguimos! Ya conoces a las personas; hoy vas a decir qué hacen: {eating}, {drinking}, {reading} y {writing}. Mira bien cada imagen.", starts: [0.07, 0.48, 1.52, 1.68, 2.08, 2.16, 2.32, 3.28, 3.68, 3.88, 4.04, 4.48, 4.72, 5.6, 6.24, 7.04, 7.52, 7.68, 8.56, 8.88, 9.36, 9.88], end: 10.4, audio: require('../assets/section-host/lesson-2-pronouns-learn-v1.mp3') },
    Recognize: { text: "Comer, beber, leer y escribir: cuatro acciones nuevas. Si alguna no se te quedó, es normal; para eso es esta parte. Elige la opción correcta y, si dudas, mira la traducción.", starts: [0.08, 0.64, 1.2, 1.6, 1.71, 2.48, 2.8, 3.28, 4.0, 4.16, 4.44, 4.56, 4.68, 4.8, 5.36, 5.72, 6.24, 6.56, 6.76, 6.88, 7.24, 7.84, 8.12, 8.24, 8.72, 9.2, 9.44, 9.56, 10.16, 10.44, 10.56], end: 11.36, audio: require('../assets/section-host/lesson-2-pronouns-recognize-v1.mp3') },
    Listen: { text: "Ya reconoces {he is eating} y {she is reading}. Ahora toca entenderlas de oído. Escucha con calma, repite si lo necesitas, y elige.", starts: [0.16, 0.32, 1.12, 1.4, 1.76, 2.08, 2.32, 2.56, 2.72, 3.68, 4.04, 4.32, 4.88, 4.96, 5.68, 6.2, 6.44, 7.04, 7.48, 7.6, 7.73, 8.64, 8.96], end: 9.44, audio: require('../assets/section-host/lesson-2-pronouns-listen-v1.mp3') },
    Speak: { text: "Se aprende con experiencia y con paciencia, así que habla sin miedo. Prepara el micrófono, escucha el ejemplo y repítelo.", starts: [0.08, 0.24, 0.64, 0.8, 1.64, 1.88, 2.08, 2.96, 3.32, 3.52, 3.84, 4.13, 4.72, 4.96, 5.12, 5.76, 6.2, 6.32, 6.88, 7.16], end: 7.76, audio: require('../assets/section-host/lesson-2-pronouns-speak-v1.mp3') },
    Use: { text: "Ahora arma las frases: {the boy} es {he}, y {the girl} es {she}. ¿Quieres saber más de gramática? Pregúntale a tu tutor de IA, ¡para eso está!", starts: [0.16, 0.56, 0.96, 1.12, 2.0, 2.16, 2.56, 2.88, 3.44, 3.76, 4.16, 4.48, 4.8, 5.6, 5.88, 6.2, 6.36, 6.48, 7.32, 7.8, 7.88, 7.96, 8.28, 8.4, 9.01, 9.2, 9.44], end: 10.08, audio: require('../assets/section-host/lesson-2-pronouns-use-v1.mp3') },
  },
  "lesson-3-two-people": {
    Learn: { text: "Ya hablas de una persona. Hoy vas a hablar de dos, con una palabra muy útil: {they}. Fíjate en las imágenes.", starts: [0.08, 0.24, 0.6, 0.72, 0.96, 1.84, 2.16, 2.35, 2.4, 2.72, 2.96, 3.44, 3.6, 3.76, 4.4, 4.64, 5.44, 6.24, 6.6, 6.72, 6.88], end: 7.68, audio: require('../assets/section-host/lesson-3-two-people-learn-v1.mp3') },
    Recognize: { text: "Correr, nadar, sentarse, dormir: ¡tu lista de acciones ya creció! Elige la opción correcta. Si te equivocas, toca Saber más: tu tutor de IA te explica por qué.", starts: [0.23, 0.72, 1.28, 2.08, 2.88, 3.04, 3.32, 3.6, 3.92, 4.08, 4.96, 5.32, 5.48, 5.76, 6.56, 6.72, 6.8, 7.52, 7.92, 8.32, 8.96, 9.15, 9.4, 9.52, 9.88, 10.0, 10.48, 10.64], end: 11.12, audio: require('../assets/section-host/lesson-3-two-people-recognize-v1.mp3') },
    Listen: { text: "Ya distingues {they are running} y {she is sleeping}. Ahora abre bien los oídos: escucha primero, y luego elige.", starts: [0.08, 0.2, 1.04, 1.32, 1.52, 2.08, 2.32, 2.6, 2.92, 3.92, 4.4, 4.76, 5.12, 5.28, 6.12, 6.48, 7.16, 7.28, 7.84], end: 8.32, audio: require('../assets/section-host/lesson-3-two-people-listen-v1.mp3') },
    Speak: { text: "Cada vez que repites, tu boca aprende un poquito más. Enciende tu voz: el micrófono te espera.", starts: [0.08, 0.32, 0.48, 0.68, 1.36, 1.48, 1.84, 2.32, 2.56, 3.04, 3.68, 4.2, 4.32, 4.88, 5.04, 5.64, 5.88], end: 6.48, audio: require('../assets/section-host/lesson-3-two-people-speak-v1.mp3') },
    Use: { text: "¡Solo falta un paso! Arma las frases con calma. Recuerda: una persona, {he is}; dos personas, {they are}.", starts: [0.15, 0.48, 0.8, 1.0, 1.92, 2.24, 2.48, 2.88, 3.28, 4.0, 4.88, 5.44, 5.92, 6.24, 7.04, 7.28, 8.24, 8.56], end: 9.12, audio: require('../assets/section-host/lesson-3-two-people-use-v1.mp3') },
  },
  "lesson-4-children-siblings": {
    Learn: { text: "Hoy conoces a los más chiquitos de la familia: {baby} y {child}. ¡Vamos!", starts: [0.07, 0.24, 0.72, 0.8, 1.2, 1.48, 1.92, 2.0, 2.12, 2.96, 3.52, 3.68, 4.4], end: 5.2, audio: require('../assets/section-host/lesson-4-children-siblings-learn-v1.mp3') },
    Recognize: { text: "Familia, bebés y niños: ya son parte de tu vocabulario. A ver cuánto recuerdas.", starts: [0.08, 0.72, 1.2, 1.28, 2.08, 2.24, 2.56, 2.92, 3.04, 3.24, 4.16, 4.24, 4.48, 4.8], end: 5.52, audio: require('../assets/section-host/lesson-4-children-siblings-recognize-v1.mp3') },
    Listen: { text: "Ya distingues {baby} y {babies}. Ahora, a reconocerlos de oído.", starts: [0.08, 0.2, 0.88, 1.52, 1.68, 2.72, 3.44, 3.52, 4.4, 4.56], end: 5.2, audio: require('../assets/section-host/lesson-4-children-siblings-listen-v1.mp3') },
    Speak: { text: "Tu oído ya hizo su parte. ¡Le toca a tu voz!", starts: [0.15, 0.24, 0.64, 0.88, 1.2, 1.44, 1.92, 2.24, 2.53, 2.64, 2.8], end: 3.36, audio: require('../assets/section-host/lesson-4-children-siblings-speak-v1.mp3') },
    Use: { text: "¡Última parte! Un niño es {child}, y varios son {children}. Ármalo tú.", starts: [0.08, 0.48, 1.28, 1.52, 2.08, 2.48, 3.2, 3.44, 4.08, 4.56, 5.44, 5.84], end: 6.32, audio: require('../assets/section-host/lesson-4-children-siblings-use-v1.mp3') },
  },
  "lesson-1-5-brothers-sisters-adults": {
    Learn: { text: "La familia crece: hoy llegan {brother}, {sister} y {adult}.", starts: [0.16, 0.32, 0.96, 1.84, 2.08, 2.48, 3.12, 3.76, 3.84], end: 4.64, audio: require('../assets/section-host/lesson-1-5-brothers-sisters-adults-learn-v1.mp3') },
    Recognize: { text: "Hermanos, hermanas y adultos: ya los viste. Paso a paso se llega lejos. ¡A elegir!", starts: [0.08, 0.72, 1.28, 1.36, 2.24, 2.4, 2.56, 3.28, 3.6, 3.72, 4.08, 4.24, 4.56, 5.24, 5.36], end: 6.08, audio: require('../assets/section-host/lesson-1-5-brothers-sisters-adults-recognize-v1.mp3') },
    Listen: { text: "Cuando lees {he is a brother}, ya sabes quién es. ¿Y si solo lo escuchas? ¡Vamos a probar!", starts: [0.08, 0.4, 0.88, 1.12, 1.28, 1.48, 2.16, 2.4, 2.8, 3.04, 3.76, 3.92, 4.04, 4.28, 4.44, 5.28, 5.63, 5.68], end: 6.4, audio: require('../assets/section-host/lesson-1-5-brothers-sisters-adults-listen-v1.mp3') },
    Speak: { text: "Nadie habla perfecto el primer día. Lo importante es decirlo. ¡Escucha y repite!", starts: [0.24, 0.64, 1.08, 1.4, 1.52, 1.84, 2.48, 2.72, 3.16, 3.28, 4.21, 4.96, 5.12], end: 5.84, audio: require('../assets/section-host/lesson-1-5-brothers-sisters-adults-speak-v1.mp3') },
    Use: { text: "Ya hablas de hermanos en inglés. Ahora arma las frases, y fíjate: {a brother}, pero {an adult}.", starts: [0.08, 0.24, 0.52, 0.64, 1.04, 1.12, 2.08, 2.56, 2.88, 3.04, 3.68, 3.76, 4.56, 4.72, 5.44, 6.0, 6.36], end: 6.88, audio: require('../assets/section-host/lesson-1-5-brothers-sisters-adults-use-v1.mp3') },
  },
  "lesson-5-parents-grandparents": {
    Learn: { text: "Hoy presentas a papá, a mamá y a los abuelos: {father}, {mother}, {grandfather} y {grandmother}.", starts: [0.07, 0.24, 0.76, 0.88, 1.52, 1.68, 2.16, 2.28, 2.4, 2.56, 3.6, 4.32, 5.16, 5.84, 6.0], end: 6.96, audio: require('../assets/section-host/lesson-5-parents-grandparents-learn-v1.mp3') },
    Recognize: { text: "Papás, abuelos y nietos: ¡ya está casi toda la familia! Vamos a ver a quién reconoces.", starts: [0.08, 0.64, 1.12, 1.2, 1.95, 2.08, 2.4, 2.84, 3.08, 3.2, 4.08, 4.28, 4.4, 4.56, 4.68, 4.96], end: 5.84, audio: require('../assets/section-host/lesson-5-parents-grandparents-recognize-v1.mp3') },
    Listen: { text: "{Grandfather} y {grandmother} son palabras largas, y ya las conoces. Escúchalas con calma.", starts: [0.16, 0.88, 1.04, 1.92, 2.16, 2.88, 3.68, 3.84, 4.08, 4.24, 5.28, 5.84, 6.12], end: 6.72, audio: require('../assets/section-host/lesson-5-parents-grandparents-listen-v1.mp3') },
    Speak: { text: "Las palabras largas se dicen sin prisa. Respira, escucha y repite.", starts: [0.08, 0.32, 0.8, 1.28, 1.44, 1.88, 2.08, 2.88, 3.84, 4.72, 4.88], end: 5.68, audio: require('../assets/section-host/lesson-5-parents-grandparents-speak-v1.mp3') },
    Use: { text: "¡Falta poquito! Al armar las frases, recuerda: {parents} son los padres, y {grandparents}, los abuelos.", starts: [0.08, 0.48, 1.68, 1.84, 2.16, 2.32, 2.88, 3.76, 4.4, 4.56, 4.8, 5.52, 5.68, 6.64, 6.88], end: 7.6, audio: require('../assets/section-host/lesson-5-parents-grandparents-use-v1.mp3') },
  },
  "lesson-6-family-actions": {
    Learn: { text: "¿Qué hace tu familia en casa? Hoy lo dices en inglés: {playing}, {studying}, {working}, {cooking} y {talking}.", starts: [0.07, 0.24, 0.48, 0.64, 0.96, 1.08, 1.84, 2.08, 2.2, 2.52, 2.64, 3.44, 4.24, 5.04, 5.76, 6.4, 6.64], end: 7.44, audio: require('../assets/section-host/lesson-6-family-actions-learn-v1.mp3') },
    Recognize: { text: "Jugar, estudiar, trabajar, cocinar y hablar: cinco acciones de un jalón. Vamos a repasarlas.", starts: [0.16, 0.72, 1.44, 2.24, 2.68, 2.8, 3.52, 3.84, 4.32, 4.48, 4.64, 5.28, 5.56, 5.68], end: 6.56, audio: require('../assets/section-host/lesson-6-family-actions-recognize-v1.mp3') },
    Listen: { text: "Si ves {she is cooking}, ya sabes qué pasa. Ahora entiéndelo con el oído.", starts: [0.08, 0.4, 0.64, 0.84, 1.0, 1.68, 2.0, 2.48, 2.64, 3.52, 3.88, 4.4, 4.52, 4.64], end: 5.28, audio: require('../assets/section-host/lesson-6-family-actions-listen-v1.mp3') },
    Speak: { text: "Practicar es como entrenar un músculo. ¡Dale fuerza a tu inglés, en voz alta!", starts: [0.08, 0.72, 0.88, 1.04, 1.44, 1.6, 2.43, 2.8, 3.16, 3.24, 3.36, 4.0, 4.16, 4.48], end: 5.12, audio: require('../assets/section-host/lesson-6-family-actions-speak-v1.mp3') },
    Use: { text: "Ya puedes contar un día en familia. Para cerrar, arma las frases: {the father is}, pero {the parents are}.", starts: [0.08, 0.24, 0.6, 0.84, 0.96, 1.12, 1.31, 2.16, 2.4, 3.04, 3.36, 3.52, 4.4, 4.76, 5.12, 5.76, 6.4, 6.76, 7.2], end: 7.68, audio: require('../assets/section-host/lesson-6-family-actions-use-v1.mp3') },
  },
  "lesson-7-is-are-not": {
    Learn: { text: "Una palabra chiquita puede cambiarlo todo: {not}. Hoy vas a decir lo que alguien no hace.", starts: [0.08, 0.32, 0.72, 1.44, 1.72, 2.6, 3.36, 4.28, 4.56, 4.76, 4.92, 5.2, 5.4, 5.52, 6.12, 6.32], end: 6.88, audio: require('../assets/section-host/lesson-7-is-are-not-learn-v1.mp3') },
    Recognize: { text: "Ahora también sabes decir que no. Mira bien cada imagen antes de elegir.", starts: [0.16, 0.56, 0.96, 1.28, 1.68, 1.84, 2.56, 2.8, 3.2, 3.44, 3.92, 4.2, 4.28], end: 5.04, audio: require('../assets/section-host/lesson-7-is-are-not-recognize-v1.mp3') },
    Listen: { text: "Pon mucha atención: si escuchas {not}, la respuesta cambia. ¡Que no te engañe!", starts: [0.07, 0.32, 0.72, 1.68, 1.84, 2.48, 3.04, 3.2, 3.84, 4.64, 4.88, 5.04, 5.24], end: 6.0, audio: require('../assets/section-host/lesson-7-is-are-not-listen-v1.mp3') },
    Speak: { text: "Construyes tu inglés ladrillo por ladrillo. Dilo con confianza.", starts: [0.08, 0.68, 0.8, 1.28, 1.92, 2.08, 2.96, 3.28, 3.44], end: 4.32, audio: require('../assets/section-host/lesson-7-is-are-not-speak-v1.mp3') },
    Use: { text: "Un último reto: al armar las frases, {not} va después de {is} o de {are}.", starts: [0.08, 0.32, 0.8, 1.52, 1.76, 2.0, 2.16, 2.88, 3.2, 3.48, 3.84, 4.08, 4.56, 4.8, 4.96], end: 5.6, audio: require('../assets/section-host/lesson-7-is-are-not-use-v1.mp3') },
  },
  "lesson-8-who": {
    Learn: { text: "Hasta ahora contestabas. ¡Hoy vas a preguntar! La palabra clave es {who}: quién.", starts: [0.08, 0.36, 0.64, 1.84, 2.32, 2.56, 2.76, 3.76, 3.92, 4.24, 4.76, 5.12, 5.84], end: 6.56, audio: require('../assets/section-host/lesson-8-who-learn-v1.mp3') },
    Recognize: { text: "Preguntar y contestar: así empieza una conversación. Encuentra la frase que va con cada imagen.", starts: [0.08, 0.64, 0.72, 1.6, 2.04, 2.4, 2.64, 3.6, 4.08, 4.24, 4.64, 4.8, 4.96, 5.24, 5.68], end: 6.24, audio: require('../assets/section-host/lesson-8-who-recognize-v1.mp3') },
    Listen: { text: "¡Ya entiendes la pregunta {who is she}! Ahora escucha bien de quién se habla.", starts: [0.08, 0.36, 0.8, 0.88, 1.6, 1.92, 2.32, 2.96, 3.36, 3.88, 4.2, 4.4, 4.72, 4.88], end: 5.44, audio: require('../assets/section-host/lesson-8-who-listen-v1.mp3') },
    Speak: { text: "La curiosidad también se practica. ¡Pregunta fuerte y claro!", starts: [0.16, 0.32, 1.07, 1.52, 1.64, 2.4, 3.04, 3.4, 3.52], end: 4.16, audio: require('../assets/section-host/lesson-8-who-speak-v1.mp3') },
    Use: { text: "Preguntas, contestas, ¡y ahora armas! {Who is he} es para uno; {who are they}, para varios.", starts: [0.07, 0.8, 1.68, 1.84, 2.48, 3.52, 3.68, 3.96, 4.24, 4.52, 4.72, 5.36, 5.52, 5.84, 6.24, 6.6], end: 7.28, audio: require('../assets/section-host/lesson-8-who-use-v1.mp3') },
  },
  "lesson-1-10-pets": {
    Learn: { text: "Hoy llegan los más consentidos de la casa: {dog}, {cat}, {bird} y {rabbit}.", starts: [0.08, 0.32, 0.76, 1.04, 1.36, 2.0, 2.08, 2.24, 3.04, 3.68, 4.32, 4.8, 4.96], end: 5.68, audio: require('../assets/section-host/lesson-1-10-pets-learn-v1.mp3') },
    Recognize: { text: "Perro, gato, pájaro y conejo: ¡ya tienes un pequeño zoológico! A ver si los reconoces.", starts: [0.08, 0.64, 1.2, 1.56, 1.68, 2.4, 2.75, 3.04, 3.2, 3.56, 4.56, 4.72, 4.88, 5.0, 5.12], end: 5.92, audio: require('../assets/section-host/lesson-1-10-pets-recognize-v1.mp3') },
    Listen: { text: "{The dog is a pet}: eso ya lo entiendes. Descubre ahora de qué mascota se habla.", starts: [0.08, 0.36, 0.56, 0.72, 0.88, 1.68, 2.0, 2.12, 2.28, 3.2, 3.68, 4.12, 4.32, 4.44, 4.96, 5.12], end: 5.76, audio: require('../assets/section-host/lesson-1-10-pets-listen-v1.mp3') },
    Speak: { text: "¿Te acuerdas de tu primera lección? Mira todo lo que has avanzado. ¡Ahora, en voz alta!", starts: [0.08, 0.19, 0.6, 0.72, 0.88, 1.12, 2.08, 2.56, 2.88, 3.0, 3.12, 3.24, 4.27, 4.88, 5.12, 5.36], end: 5.92, audio: require('../assets/section-host/lesson-1-10-pets-speak-v1.mp3') },
    Use: { text: "Tus mascotas ya tienen nombre en inglés. Una es {pet}, y varias son {pets}. ¡A armar!", starts: [0.07, 0.24, 0.8, 0.99, 1.32, 1.52, 1.68, 2.48, 2.8, 3.2, 3.68, 3.84, 4.24, 4.72, 5.2, 5.4], end: 6.08, audio: require('../assets/section-host/lesson-1-10-pets-use-v1.mp3') },
  },
  "lesson-1-11-friends-people": {
    Learn: { text: "Hoy sumas a la gente que te rodea: {friend}, {husband}, {wife} y {people}.", starts: [0.08, 0.36, 0.64, 0.75, 0.84, 1.16, 1.28, 1.44, 2.24, 2.96, 3.76, 4.4, 4.72], end: 5.44, audio: require('../assets/section-host/lesson-1-11-friends-people-learn-v1.mp3') },
    Recognize: { text: "Amigos, esposos, hijos: ya puedes presentar a casi cualquiera. Vamos a repasarlos.", starts: [0.08, 0.72, 1.68, 2.48, 2.72, 3.04, 3.44, 3.6, 3.92, 4.88, 5.16, 5.28], end: 6.16, audio: require('../assets/section-host/lesson-1-11-friends-people-recognize-v1.mp3') },
    Listen: { text: "Conoces a {the husband} y a {the wife}. Vienen frases más largas, y tú puedes: escúchalas completas.", starts: [0.08, 0.52, 0.72, 0.96, 1.6, 1.76, 1.92, 2.08, 2.96, 3.28, 3.84, 4.16, 4.8, 4.88, 5.04, 5.76, 6.48], end: 7.52, audio: require('../assets/section-host/lesson-1-11-friends-people-listen-v1.mp3') },
    Speak: { text: "Una frase larga se dice por partes. Escucha, toma aire y repite.", starts: [0.08, 0.32, 0.72, 1.2, 1.44, 1.72, 1.96, 2.64, 3.44, 3.84, 4.32, 4.48], end: 5.28, audio: require('../assets/section-host/lesson-1-11-friends-people-speak-v1.mp3') },
    Use: { text: "¡Qué frases tan completas! Al armarlas, recuerda: {person} es una, y {people} son varias.", starts: [0.14, 0.24, 0.84, 1.04, 2.4, 2.56, 3.28, 4.24, 4.8, 5.04, 5.6, 6.0, 6.36, 6.6], end: 7.28, audio: require('../assets/section-host/lesson-1-11-friends-people-use-v1.mp3') },
  },
  "lesson-9-unit-review": {
    Learn: { text: "¡Llegó el repaso de la unidad! Disfruta: vas a reconocer personas, acciones y a toda la familia.", starts: [0.08, 0.4, 0.6, 1.0, 1.08, 1.2, 2.16, 3.2, 3.4, 3.52, 4.28, 4.8, 5.52, 5.72, 5.92, 6.24, 6.36], end: 7.12, audio: require('../assets/section-host/lesson-9-unit-review-learn-v1.mp3') },
    Recognize: { text: "Todo esto ya lo viste por separado, y hoy lo juntas. Elige con confianza.", starts: [0.08, 0.32, 0.64, 0.8, 0.92, 1.2, 1.36, 2.16, 2.32, 2.72, 2.96, 3.84, 4.32, 4.52], end: 5.28, audio: require('../assets/section-host/lesson-9-unit-review-recognize-v1.mp3') },
    Listen: { text: "{They are a family}: esa frase ya es tuya. Ahora, la unidad entera de oído. ¡Con calma!", starts: [0.08, 0.32, 0.56, 0.8, 1.88, 2.08, 2.64, 2.8, 3.0, 3.84, 4.48, 4.64, 5.28, 5.64, 5.76, 6.4, 6.72], end: 7.6, audio: require('../assets/section-host/lesson-9-unit-review-listen-v1.mp3') },
    Speak: { text: "Es tu momento: vas a decir frases de toda la unidad. ¡Que se escuche!", starts: [0.08, 0.32, 0.64, 1.36, 1.56, 1.72, 2.0, 2.52, 2.72, 3.0, 3.12, 3.84, 4.0, 4.2], end: 5.04, audio: require('../assets/section-host/lesson-9-unit-review-speak-v1.mp3') },
    Use: { text: "¡Última sección del repaso! Arma las frases, que la gran celebración te espera.", starts: [0.07, 0.56, 0.96, 1.16, 2.08, 2.4, 2.64, 3.2, 3.36, 3.52, 3.88, 4.48, 4.76], end: 5.28, audio: require('../assets/section-host/lesson-9-unit-review-use-v1.mp3') },
  },
};

/** What the squirrel says about the answers of the section just finished, by the section that follows it. */
export const ANSWER_REACTIONS: Readonly<Record<'Listen' | 'Speak' | 'Use', Readonly<Record<string, readonly SectionHostVoice[]>>>> = {
  Listen: {
    "he-she": [
      { text: "Vas muy bien. Solo cuida esto: {he} es él, y {she} es ella.", starts: [0.08, 0.48, 0.8, 1.6, 1.84, 2.16, 2.88, 3.2, 3.52, 4.0, 4.4, 4.88, 5.32], end: 5.76, audio: require('../assets/section-host/react-listen-he-she-1-v1.mp3') },
    ],
    "boy-girl": [
      { text: "¡Bien! Un detalle: {boy} es niño, y {girl} es niña.", starts: [0.16, 1.12, 1.44, 2.24, 2.72, 3.04, 3.68, 3.84, 4.4, 4.64], end: 5.28, audio: require('../assets/section-host/react-listen-boy-girl-1-v1.mp3') },
    ],
    "man-woman": [
      { text: "¡Vas bien! Fíjate en esto: {man} es hombre, y {woman} es mujer.", starts: [0.08, 0.4, 1.28, 1.6, 1.84, 2.56, 3.04, 3.32, 4.0, 4.24, 4.8, 5.04], end: 5.76, audio: require('../assets/section-host/react-listen-man-woman-1-v1.mp3') },
    ],
    "boy-man": [
      { text: "Ojo con la edad: {boy} es un niño, y {man} es un hombre.", starts: [0.08, 0.4, 0.56, 0.84, 1.6, 2.0, 2.24, 2.44, 2.96, 3.36, 3.92, 4.12, 4.24], end: 4.96, audio: require('../assets/section-host/react-listen-boy-man-1-v1.mp3') },
    ],
    "girl-woman": [
      { text: "Ojo con la edad: {girl} es una niña, y {woman} es una mujer.", starts: [0.08, 0.4, 0.52, 0.64, 1.52, 2.0, 2.24, 2.4, 3.04, 3.36, 3.92, 4.16, 4.32], end: 5.04, audio: require('../assets/section-host/react-listen-girl-woman-1-v1.mp3') },
    ],
    "father-mother": [
      { text: "¡Muy bien! Para no confundirlos: {father} es papá, y {mother} es mamá.", starts: [0.16, 0.48, 1.36, 1.6, 1.8, 2.96, 3.52, 3.76, 4.52, 4.72, 5.28, 5.52], end: 6.16, audio: require('../assets/section-host/react-listen-father-mother-1-v1.mp3') },
    ],
    "brother-sister": [
      { text: "¡Vas bien! Recuerda: {brother} es hermano, y {sister} es hermana.", starts: [0.08, 0.48, 1.36, 2.24, 2.88, 3.04, 3.76, 4.0, 4.56, 4.72], end: 5.52, audio: require('../assets/section-host/react-listen-brother-sister-1-v1.mp3') },
    ],
    "grandfather-grandmother": [
      { text: "Casi, casi: {grandfather} es el abuelo, y {grandmother}, la abuela.", starts: [0.07, 0.72, 1.6, 2.4, 2.6, 2.72, 3.44, 3.76, 4.72, 4.88], end: 5.6, audio: require('../assets/section-host/react-listen-grandfather-grandmother-1-v1.mp3') },
    ],
    "husband-wife": [
      { text: "¡Bien! Para la próxima: {husband} es esposo, y {wife} es esposa.", starts: [0.16, 0.96, 1.2, 1.32, 2.24, 2.88, 3.24, 4.08, 4.24, 4.8, 5.16], end: 5.92, audio: require('../assets/section-host/react-listen-husband-wife-1-v1.mp3') },
    ],
    "son-daughter": [
      { text: "Un detallito: {son} es hijo, y {daughter} es hija.", starts: [0.08, 0.28, 1.2, 1.6, 1.92, 2.56, 2.96, 3.6, 3.92], end: 4.64, audio: require('../assets/section-host/react-listen-son-daughter-1-v1.mp3') },
    ],
    "parents-grandparents": [
      { text: "¡Bien! {Parents} son los padres. Con {grand} al principio, ya son los abuelos.", starts: [0.16, 1.2, 1.76, 1.92, 2.16, 3.04, 3.28, 3.6, 3.72, 4.56, 4.8, 4.96, 5.12], end: 6.0, audio: require('../assets/section-host/react-listen-parents-grandparents-1-v1.mp3') },
    ],
    "parents-children": [
      { text: "Vas bien. Recuerda: {parents} son los padres, y {children}, los niños.", starts: [0.08, 0.4, 1.28, 2.24, 2.88, 3.16, 3.4, 4.08, 4.24, 4.96, 5.32], end: 6.0, audio: require('../assets/section-host/react-listen-parents-children-1-v1.mp3') },
    ],
    "number": [
      { text: "Un detalle importante: fíjate si es uno o son varios. Con uno, {is}. Con varios, {are}.", starts: [0.08, 0.36, 0.76, 1.76, 2.16, 2.36, 2.56, 2.96, 3.04, 3.4, 4.16, 4.4, 5.12, 5.92, 6.16, 7.04], end: 7.68, audio: require('../assets/section-host/react-listen-number-1-v1.mp3') },
    ],
    "not": [
      { text: "¡Cuidado con {not}! Cuando aparece, la frase dice que no.", starts: [0.07, 0.56, 0.8, 1.68, 2.0, 2.72, 2.88, 3.28, 3.68, 3.92], end: 4.48, audio: require('../assets/section-host/react-listen-not-1-v1.mp3') },
    ],
    "eating": [
      { text: "¡Muy bien! Una palabra para cuidar: {eating} es comer.", starts: [0.16, 0.44, 1.36, 1.6, 2.0, 2.16, 3.04, 3.68, 4.0], end: 4.72, audio: require('../assets/section-host/react-listen-eating-1-v1.mp3') },
    ],
    "drinking": [
      { text: "Vas por buen camino. Repasemos una: {drinking} es beber.", starts: [0.16, 0.4, 0.61, 0.8, 1.76, 2.32, 3.04, 3.76, 4.24], end: 4.96, audio: require('../assets/section-host/react-listen-drinking-1-v1.mp3') },
    ],
    "reading": [
      { text: "¡Bien hecho! Solo recuerda esta: {reading} es leer.", starts: [0.16, 0.6, 1.44, 1.68, 2.24, 2.96, 3.68, 4.0], end: 4.8, audio: require('../assets/section-host/react-listen-reading-1-v1.mp3') },
    ],
    "writing": [
      { text: "Casi todo quedó listo. Grábate esta: {writing} es escribir.", starts: [0.07, 0.48, 0.8, 1.04, 1.76, 2.16, 2.96, 3.6, 3.84], end: 4.64, audio: require('../assets/section-host/react-listen-writing-1-v1.mp3') },
    ],
    "running": [
      { text: "¡Muy bien! Una palabra para cuidar: {running} es correr.", starts: [0.16, 0.44, 1.36, 1.6, 2.0, 2.2, 3.12, 3.76, 4.08], end: 4.88, audio: require('../assets/section-host/react-listen-running-1-v1.mp3') },
    ],
    "sitting": [
      { text: "Vas por buen camino. Repasemos una: {sitting} es estar sentado.", starts: [0.08, 0.4, 0.64, 0.96, 1.92, 2.48, 3.2, 3.76, 4.08, 4.56], end: 5.28, audio: require('../assets/section-host/react-listen-sitting-1-v1.mp3') },
    ],
    "swimming": [
      { text: "¡Bien hecho! Solo recuerda esta: {swimming} es nadar.", starts: [0.08, 0.48, 1.44, 1.68, 2.28, 2.96, 3.6, 4.0], end: 4.8, audio: require('../assets/section-host/react-listen-swimming-1-v1.mp3') },
    ],
    "sleeping": [
      { text: "Casi todo quedó listo. Grábate esta: {sleeping} es dormir.", starts: [0.07, 0.48, 0.8, 1.04, 1.84, 2.24, 3.04, 3.76, 4.16], end: 4.96, audio: require('../assets/section-host/react-listen-sleeping-1-v1.mp3') },
    ],
    "playing": [
      { text: "¡Muy bien! Una palabra para cuidar: {playing} es jugar.", starts: [0.16, 0.44, 1.36, 1.6, 2.0, 2.2, 3.32, 3.76, 4.16], end: 4.96, audio: require('../assets/section-host/react-listen-playing-1-v1.mp3') },
    ],
    "studying": [
      { text: "Vas por buen camino. Repasemos una: {studying} es estudiar.", starts: [0.08, 0.4, 0.61, 0.8, 1.76, 2.44, 3.12, 3.84, 4.24], end: 5.2, audio: require('../assets/section-host/react-listen-studying-1-v1.mp3') },
    ],
    "working": [
      { text: "¡Bien hecho! Solo recuerda esta: {working} es trabajar.", starts: [0.08, 0.48, 1.44, 1.68, 2.28, 2.96, 3.68, 4.0], end: 4.96, audio: require('../assets/section-host/react-listen-working-1-v1.mp3') },
    ],
    "cooking": [
      { text: "Casi todo quedó listo. Grábate esta: {cooking} es cocinar.", starts: [0.07, 0.48, 0.8, 1.04, 1.76, 2.16, 2.96, 3.52, 3.84], end: 4.72, audio: require('../assets/section-host/react-listen-cooking-1-v1.mp3') },
    ],
    "talking": [
      { text: "¡Muy bien! Una palabra para cuidar: {talking} es hablar.", starts: [0.16, 0.48, 1.44, 1.68, 2.08, 2.28, 3.16, 3.84, 4.16], end: 5.04, audio: require('../assets/section-host/react-listen-talking-1-v1.mp3') },
    ],
    "family": [
      { text: "Vas por buen camino. Repasemos una: {family} es familia.", starts: [0.16, 0.4, 0.61, 0.8, 1.76, 2.32, 3.12, 3.84, 4.24], end: 5.12, audio: require('../assets/section-host/react-listen-family-1-v1.mp3') },
    ],
    "baby": [
      { text: "¡Bien hecho! Solo recuerda esta: {baby} es bebé.", starts: [0.16, 0.6, 1.44, 1.68, 2.24, 2.96, 3.68, 4.0], end: 4.56, audio: require('../assets/section-host/react-listen-baby-1-v1.mp3') },
    ],
    "child": [
      { text: "Casi todo quedó listo. Grábate esta: {child} es niño.", starts: [0.08, 0.48, 0.8, 1.04, 1.76, 2.16, 2.96, 3.68, 3.92], end: 4.56, audio: require('../assets/section-host/react-listen-child-1-v1.mp3') },
    ],
    "adult": [
      { text: "¡Muy bien! Una palabra para cuidar: {adult} es adulto.", starts: [0.16, 0.48, 1.36, 1.6, 2.08, 2.24, 3.04, 3.76, 4.24], end: 4.96, audio: require('../assets/section-host/react-listen-adult-1-v1.mp3') },
    ],
    "friend": [
      { text: "Vas por buen camino. Repasemos una: {friend} es amigo.", starts: [0.24, 0.48, 0.72, 1.04, 2.0, 2.56, 3.28, 3.92, 4.24], end: 5.12, audio: require('../assets/section-host/react-listen-friend-1-v1.mp3') },
    ],
    "person": [
      { text: "¡Bien hecho! Solo recuerda esta: {person} es persona.", starts: [0.08, 0.52, 1.36, 1.68, 2.08, 2.8, 3.6, 3.92], end: 4.8, audio: require('../assets/section-host/react-listen-person-1-v1.mp3') },
    ],
    "pet": [
      { text: "Casi todo quedó listo. Grábate esta: {pet} es mascota.", starts: [0.07, 0.48, 0.8, 1.04, 1.84, 2.24, 3.04, 3.6, 3.87], end: 4.72, audio: require('../assets/section-host/react-listen-pet-1-v1.mp3') },
    ],
    "dog": [
      { text: "¡Muy bien! Una palabra para cuidar: {dog} es perro.", starts: [0.16, 0.48, 1.36, 1.6, 2.08, 2.24, 3.12, 3.76, 4.08], end: 4.8, audio: require('../assets/section-host/react-listen-dog-1-v1.mp3') },
    ],
    "cat": [
      { text: "Vas por buen camino. Repasemos una: {cat} es gato.", starts: [0.24, 0.48, 0.72, 1.04, 2.0, 2.56, 3.28, 3.84, 4.16], end: 4.88, audio: require('../assets/section-host/react-listen-cat-1-v1.mp3') },
    ],
    "bird": [
      { text: "¡Bien hecho! Solo recuerda esta: {bird} es pájaro.", starts: [0.08, 0.52, 1.36, 1.6, 2.2, 2.88, 3.44, 3.84], end: 4.56, audio: require('../assets/section-host/react-listen-bird-1-v1.mp3') },
    ],
    "rabbit": [
      { text: "Casi todo quedó listo. Grábate esta: {rabbit} es conejo.", starts: [0.08, 0.48, 0.8, 1.04, 1.76, 2.16, 2.96, 3.68, 3.92], end: 4.72, audio: require('../assets/section-host/react-listen-rabbit-1-v1.mp3') },
    ],
    "perfect": [
      { text: "¡Todas a la primera! Se nota que pusiste mucha atención.", starts: [0.07, 0.44, 0.52, 0.64, 1.6, 1.84, 2.16, 2.32, 2.88, 3.28], end: 4.24, audio: require('../assets/section-host/react-listen-perfect-1-v1.mp3') },
      { text: "¡Cero errores! Me hiciste mover la cola de gusto.", starts: [0.08, 0.68, 1.52, 1.68, 2.08, 2.4, 2.68, 2.88, 3.08], end: 3.92, audio: require('../assets/section-host/react-listen-perfect-2-v1.mp3') },
      { text: "¡Impecable! No se te escapó ni una.", starts: [0.07, 1.52, 1.68, 1.84, 1.92, 2.48, 2.72], end: 3.36, audio: require('../assets/section-host/react-listen-perfect-3-v1.mp3') },
      { text: "¡Perfecto de principio a fin! Qué orgullo.", starts: [0.07, 0.88, 1.0, 1.6, 1.76, 2.48, 2.64], end: 3.6, audio: require('../assets/section-host/react-listen-perfect-4-v1.mp3') },
    ],
    "few": [
      { text: "¡Muy bien! Se te escapó muy poquito, y para eso es la práctica.", starts: [0.16, 0.48, 1.36, 1.52, 1.6, 2.16, 2.48, 3.2, 3.48, 3.68, 4.0, 4.16, 4.32], end: 5.12, audio: require('../assets/section-host/react-listen-few-1-v1.mp3') },
      { text: "¡Buen trabajo! Los errores que tuviste también te están enseñando.", starts: [0.08, 0.4, 1.6, 1.76, 2.16, 2.29, 2.88, 3.44, 3.52, 3.92], end: 4.8, audio: require('../assets/section-host/react-listen-few-2-v1.mp3') },
      { text: "¡Vas muy bien! Lo que faltó lo vas a volver a practicar.", starts: [0.08, 0.48, 0.84, 1.76, 1.92, 2.08, 2.48, 2.8, 3.08, 3.2, 3.44, 3.52], end: 4.4, audio: require('../assets/section-host/react-listen-few-3-v1.mp3') },
    ],
    "many": [
      { text: "Esta parte costó, y está bien: equivocarse también es aprender. Lo mismo vuelve en la siguiente sección.", starts: [0.08, 0.4, 0.96, 1.68, 1.88, 2.08, 2.8, 3.68, 4.28, 4.4, 5.36, 5.52, 5.84, 6.12, 6.2, 6.32, 6.72], end: 7.44, audio: require('../assets/section-host/react-listen-many-1-v1.mp3') },
      { text: "No te desanimes: nadie corre un maratón en un día. Vas a practicar lo mismo otra vez.", starts: [0.16, 0.32, 0.48, 1.6, 2.0, 2.2, 2.32, 2.68, 2.8, 3.16, 3.68, 3.88, 3.96, 4.4, 4.64, 5.12, 5.44], end: 6.0, audio: require('../assets/section-host/react-listen-many-2-v1.mp3') },
      { text: "Fue difícil, y aun así llegaste hasta aquí. Eso vale mucho. Vamos con otra oportunidad.", starts: [0.08, 0.4, 1.44, 1.52, 1.88, 2.12, 2.64, 2.92, 3.6, 4.0, 4.32, 5.12, 5.44, 5.56, 5.72], end: 6.64, audio: require('../assets/section-host/react-listen-many-3-v1.mp3') },
    ],
  },
  Speak: {
    "he-she": [
      { text: "Al oído se te cruzaron él y ella. Es de lo más común; con la práctica se separan solitos.", starts: [0.08, 0.32, 0.68, 0.8, 0.92, 1.52, 1.84, 2.08, 2.8, 2.92, 3.0, 3.12, 3.4, 4.05, 4.16, 4.32, 4.92, 5.04, 5.64], end: 6.32, audio: require('../assets/section-host/react-speak-he-she-1-v1.mp3') },
    ],
    "boy-girl": [
      { text: "Se te mezclaron el niño y la niña al escuchar. Fíjate en ellos ahora que hables.", starts: [0.08, 0.24, 0.44, 0.92, 1.12, 1.4, 1.48, 1.6, 1.88, 2.0, 2.96, 3.36, 3.48, 3.76, 4.04, 4.16], end: 4.88, audio: require('../assets/section-host/react-speak-boy-girl-1-v1.mp3') },
    ],
    "man-woman": [
      { text: "El hombre y la mujer se te cruzaron de oído. Tranquilidad: ya casi los distingues.", starts: [0.08, 0.24, 0.51, 0.56, 0.72, 1.04, 1.2, 1.36, 1.8, 1.92, 2.68, 3.88, 4.08, 4.48, 4.69], end: 5.28, audio: require('../assets/section-host/react-speak-man-woman-1-v1.mp3') },
    ],
    "boy-man": [
      { text: "Se te confundieron el niño y el hombre al escuchar. Piensa en la edad.", starts: [0.16, 0.24, 0.4, 1.12, 1.28, 1.6, 1.68, 1.84, 2.12, 2.24, 3.2, 3.56, 3.64, 3.92], end: 4.4, audio: require('../assets/section-host/react-speak-boy-man-1-v1.mp3') },
    ],
    "girl-woman": [
      { text: "Se te confundieron la niña y la mujer al escuchar. Piensa en la edad.", starts: [0.08, 0.24, 0.4, 1.0, 1.2, 1.48, 1.56, 1.68, 2.04, 2.16, 3.04, 3.4, 3.48, 3.76], end: 4.24, audio: require('../assets/section-host/react-speak-girl-woman-1-v1.mp3') },
    ],
    "father-mother": [
      { text: "De oído se te cruzaron papá y mamá. ¡Ellos te perdonan! Seguimos.", starts: [0.16, 0.32, 0.72, 0.84, 0.92, 1.41, 1.64, 1.72, 2.4, 2.8, 2.96, 3.92], end: 4.72, audio: require('../assets/section-host/react-speak-father-mother-1-v1.mp3') },
    ],
    "brother-sister": [
      { text: "Hermano y hermana se te mezclaron al escuchar. Ponles atención ahora.", starts: [0.08, 0.56, 0.64, 1.12, 1.28, 1.52, 2.12, 2.24, 3.2, 3.6, 4.08], end: 4.64, audio: require('../assets/section-host/react-speak-brother-sister-1-v1.mp3') },
    ],
    "grandfather-grandmother": [
      { text: "Se te cruzaron el abuelo y la abuela. Suenan muy parecido; fíjate en el final.", starts: [0.08, 0.24, 0.48, 0.92, 1.04, 1.4, 1.48, 1.6, 2.32, 2.76, 3.08, 3.84, 4.16, 4.24, 4.48], end: 4.88, audio: require('../assets/section-host/react-speak-grandfather-grandmother-1-v1.mp3') },
    ],
    "husband-wife": [
      { text: "El esposo y la esposa se te mezclaron de oído. Pasa mucho; seguimos.", starts: [0.08, 0.28, 0.68, 0.76, 0.88, 1.28, 1.4, 1.52, 2.04, 2.16, 3.07, 3.36, 4.08], end: 4.8, audio: require('../assets/section-host/react-speak-husband-wife-1-v1.mp3') },
    ],
    "son-daughter": [
      { text: "Hijo e hija se te cruzaron al escuchar. Ahora que hables, dilos despacio.", starts: [0.08, 0.4, 0.52, 0.84, 0.96, 1.12, 1.68, 1.84, 2.72, 3.04, 3.25, 3.76, 4.16], end: 5.12, audio: require('../assets/section-host/react-speak-son-daughter-1-v1.mp3') },
    ],
    "parents-grandparents": [
      { text: "Se te confundieron los padres y los abuelos. Una pista: los abuelos tienen la palabra más larga.", starts: [0.16, 0.24, 0.44, 1.08, 1.32, 1.64, 1.76, 1.92, 2.72, 2.88, 3.71, 3.84, 4.4, 4.68, 4.8, 5.36, 5.68], end: 6.32, audio: require('../assets/section-host/react-speak-parents-grandparents-1-v1.mp3') },
    ],
    "parents-children": [
      { text: "Los padres y los niños se te cruzaron de oído. Ya casi los tienes.", starts: [0.08, 0.32, 0.68, 0.8, 0.96, 1.24, 1.36, 1.6, 2.08, 2.2, 2.88, 3.2, 3.52, 3.84], end: 4.4, audio: require('../assets/section-host/react-speak-parents-children-1-v1.mp3') },
    ],
    "number": [
      { text: "A veces era uno, y a veces eran varios. Ese detalle se escucha al final de la palabra y en el verbo.", starts: [0.08, 0.16, 0.48, 0.72, 1.2, 1.36, 1.44, 1.88, 2.16, 3.12, 3.52, 3.8, 3.92, 4.24, 4.6, 4.84, 4.96, 5.16, 5.6, 5.72, 5.84, 6.0], end: 6.56, audio: require('../assets/section-host/react-speak-number-1-v1.mp3') },
    ],
    "not": [
      { text: "Una palabrita se te escapó: la que dice que no. Es corta, pero cambia toda la frase.", starts: [0.08, 0.32, 0.88, 1.0, 1.12, 1.84, 2.08, 2.24, 2.56, 2.8, 3.44, 3.64, 4.16, 4.48, 4.96, 5.28, 5.44], end: 6.08, audio: require('../assets/section-host/react-speak-not-1-v1.mp3') },
    ],
    "eating": [
      { text: "De oído se te escapó una: comer. Ya sabes cuál cuidar.", starts: [0.16, 0.32, 0.68, 0.8, 0.88, 1.4, 1.92, 2.88, 3.12, 3.44, 3.68], end: 4.4, audio: require('../assets/section-host/react-speak-eating-1-v1.mp3') },
    ],
    "drinking": [
      { text: "Hubo una palabra traviesa: beber. ¡La próxima no se te va!", starts: [0.08, 0.32, 0.56, 1.04, 1.92, 2.8, 3.04, 3.76, 4.0, 4.16, 4.32], end: 4.8, audio: require('../assets/section-host/react-speak-drinking-1-v1.mp3') },
    ],
    "reading": [
      { text: "Vas bien. Al escuchar, ponle más atención a leer.", starts: [0.16, 0.4, 1.2, 1.36, 2.16, 2.64, 2.88, 3.36, 3.44], end: 4.08, audio: require('../assets/section-host/react-speak-reading-1-v1.mp3') },
    ],
    "writing": [
      { text: "Tu oído va mejorando. Todavía le falta un poquito con escribir.", starts: [0.08, 0.24, 0.64, 0.8, 1.92, 2.4, 2.52, 2.88, 3.2, 3.84, 4.0], end: 4.8, audio: require('../assets/section-host/react-speak-writing-1-v1.mp3') },
    ],
    "running": [
      { text: "De oído se te escapó una: correr. Ya sabes cuál cuidar.", starts: [0.16, 0.32, 0.68, 0.8, 0.88, 1.4, 1.96, 2.8, 3.04, 3.4, 3.6], end: 4.32, audio: require('../assets/section-host/react-speak-running-1-v1.mp3') },
    ],
    "sitting": [
      { text: "Hubo una palabra traviesa: estar sentado. ¡La próxima no se te va!", starts: [0.08, 0.44, 0.68, 1.04, 2.0, 2.48, 3.44, 3.68, 4.32, 4.48, 4.68, 4.8], end: 5.28, audio: require('../assets/section-host/react-speak-sitting-1-v1.mp3') },
    ],
    "swimming": [
      { text: "Vas bien. Al escuchar, ponle más atención a nadar.", starts: [0.16, 0.4, 1.2, 1.36, 2.08, 2.56, 2.8, 3.32, 3.4], end: 4.16, audio: require('../assets/section-host/react-speak-swimming-1-v1.mp3') },
    ],
    "sleeping": [
      { text: "Tu oído va mejorando. Todavía le falta un poquito con dormir.", starts: [0.08, 0.24, 0.64, 0.8, 1.92, 2.32, 2.48, 2.88, 3.2, 3.92, 4.08], end: 4.8, audio: require('../assets/section-host/react-speak-sleeping-1-v1.mp3') },
    ],
    "playing": [
      { text: "De oído se te escapó una: jugar. Ya sabes cuál cuidar.", starts: [0.16, 0.32, 0.68, 0.8, 0.88, 1.4, 1.92, 2.88, 3.12, 3.44, 3.68], end: 4.4, audio: require('../assets/section-host/react-speak-playing-1-v1.mp3') },
    ],
    "studying": [
      { text: "Hubo una palabra traviesa: estudiar. ¡La próxima no se te va!", starts: [0.08, 0.32, 0.56, 0.96, 1.92, 3.04, 3.28, 4.0, 4.16, 4.4, 4.6], end: 5.04, audio: require('../assets/section-host/react-speak-studying-1-v1.mp3') },
    ],
    "working": [
      { text: "Vas bien. Al escuchar, ponle más atención a trabajar.", starts: [0.16, 0.48, 1.2, 1.36, 2.16, 2.64, 2.88, 3.36, 3.44], end: 4.24, audio: require('../assets/section-host/react-speak-working-1-v1.mp3') },
    ],
    "cooking": [
      { text: "Tu oído va mejorando. Todavía le falta un poquito con cocinar.", starts: [0.08, 0.32, 0.72, 0.88, 2.0, 2.4, 2.52, 2.92, 3.12, 3.68, 3.92], end: 4.64, audio: require('../assets/section-host/react-speak-cooking-1-v1.mp3') },
    ],
    "talking": [
      { text: "De oído se te escapó una: hablar. Ya sabes cuál cuidar.", starts: [0.16, 0.32, 0.68, 0.8, 0.88, 1.4, 1.92, 2.88, 3.12, 3.56, 3.84], end: 4.64, audio: require('../assets/section-host/react-speak-talking-1-v1.mp3') },
    ],
    "family": [
      { text: "Hubo una palabra traviesa: familia. ¡La próxima no se te va!", starts: [0.08, 0.32, 0.56, 0.96, 1.92, 2.96, 3.2, 3.84, 4.0, 4.2, 4.32], end: 4.8, audio: require('../assets/section-host/react-speak-family-1-v1.mp3') },
    ],
    "baby": [
      { text: "Vas bien. Al escuchar, ponle más atención a bebé.", starts: [0.16, 0.48, 1.28, 1.44, 2.16, 2.64, 2.88, 3.36, 3.44], end: 4.08, audio: require('../assets/section-host/react-speak-baby-1-v1.mp3') },
    ],
    "child": [
      { text: "Tu oído va mejorando. Todavía le falta un poquito con niño.", starts: [0.08, 0.32, 0.72, 0.88, 2.0, 2.4, 2.52, 2.96, 3.28, 4.0, 4.16], end: 4.8, audio: require('../assets/section-host/react-speak-child-1-v1.mp3') },
    ],
    "adult": [
      { text: "De oído se te escapó una: adulto. Ya sabes cuál cuidar.", starts: [0.16, 0.32, 0.68, 0.8, 0.88, 1.4, 1.92, 2.96, 3.2, 3.6, 3.8], end: 4.56, audio: require('../assets/section-host/react-speak-adult-1-v1.mp3') },
    ],
    "friend": [
      { text: "Hubo una palabra traviesa: amigo. ¡La próxima no se te va!", starts: [0.08, 0.32, 0.56, 0.96, 1.84, 2.72, 2.96, 3.68, 3.84, 4.08, 4.28], end: 4.72, audio: require('../assets/section-host/react-speak-friend-1-v1.mp3') },
    ],
    "person": [
      { text: "Vas bien. Al escuchar, ponle más atención a persona.", starts: [0.16, 0.44, 1.25, 1.36, 2.0, 2.44, 2.72, 3.17, 3.28], end: 4.08, audio: require('../assets/section-host/react-speak-person-1-v1.mp3') },
    ],
    "pet": [
      { text: "Tu oído va mejorando. Todavía le falta un poquito con mascota.", starts: [0.08, 0.24, 0.64, 0.8, 1.92, 2.32, 2.44, 2.88, 3.24, 3.76, 3.92], end: 4.72, audio: require('../assets/section-host/react-speak-pet-1-v1.mp3') },
    ],
    "dog": [
      { text: "De oído se te escapó una: perro. Ya sabes cuál cuidar.", starts: [0.16, 0.32, 0.68, 0.8, 0.88, 1.4, 1.92, 2.72, 2.96, 3.4, 3.6], end: 4.24, audio: require('../assets/section-host/react-speak-dog-1-v1.mp3') },
    ],
    "cat": [
      { text: "Hubo una palabra traviesa: gato. ¡La próxima no se te va!", starts: [0.08, 0.32, 0.56, 0.96, 1.84, 2.64, 2.88, 3.52, 3.76, 4.0, 4.16], end: 4.56, audio: require('../assets/section-host/react-speak-cat-1-v1.mp3') },
    ],
    "bird": [
      { text: "Vas bien. Al escuchar, ponle más atención a pájaro.", starts: [0.16, 0.48, 1.28, 1.44, 2.08, 2.56, 2.8, 3.36, 3.44], end: 4.24, audio: require('../assets/section-host/react-speak-bird-1-v1.mp3') },
    ],
    "rabbit": [
      { text: "Tu oído va mejorando. Todavía le falta un poquito con conejo.", starts: [0.08, 0.32, 0.72, 0.88, 2.0, 2.4, 2.6, 2.96, 3.28, 4.0, 4.32], end: 4.96, audio: require('../assets/section-host/react-speak-rabbit-1-v1.mp3') },
    ],
    "perfect": [
      { text: "¡Qué oído! Entendiste todo a la primera.", starts: [0.22, 0.32, 1.2, 2.0, 2.28, 2.36, 2.48], end: 3.28, audio: require('../assets/section-host/react-speak-perfect-1-v1.mp3') },
      { text: "¡Todas correctas! Qué buen oído tienes.", starts: [0.16, 0.64, 1.84, 2.08, 2.4, 2.91], end: 3.52, audio: require('../assets/section-host/react-speak-perfect-2-v1.mp3') },
      { text: "¡Sin un solo error! Escuchaste con mucha atención.", starts: [0.24, 0.56, 0.8, 1.12, 1.92, 2.64, 2.96, 3.36], end: 4.24, audio: require('../assets/section-host/react-speak-perfect-3-v1.mp3') },
      { text: "¡Perfecto! Nada se le escapa a tu oído.", starts: [0.08, 1.36, 1.76, 1.88, 2.04, 2.36, 2.48, 2.64], end: 3.28, audio: require('../assets/section-host/react-speak-perfect-4-v1.mp3') },
    ],
    "improved": [
      { text: "¡Mira nada más! En la sección anterior tuviste errores, y en esta, ninguno.", starts: [0.16, 0.56, 0.88, 1.52, 1.68, 1.8, 2.16, 2.61, 3.04, 3.76, 3.84, 4.0, 4.56], end: 5.52, audio: require('../assets/section-host/react-speak-improved-1-v1.mp3') },
      { text: "¡Eso es aprender! Antes se te escaparon algunas, y ahora ni una.", starts: [0.32, 0.72, 0.88, 1.76, 2.12, 2.24, 2.4, 2.88, 3.52, 3.68, 4.32, 4.56], end: 5.12, audio: require('../assets/section-host/react-speak-improved-2-v1.mp3') },
    ],
    "few": [
      { text: "¡Muy bien! Entendiste casi todo solo con escuchar.", starts: [0.16, 0.48, 1.28, 2.0, 2.56, 2.96, 3.24, 3.36], end: 4.24, audio: require('../assets/section-host/react-speak-few-1-v1.mp3') },
      { text: "¡Buen oído! Lo poquito que faltó llega con la práctica.", starts: [0.16, 0.48, 1.36, 1.6, 2.08, 2.27, 2.76, 3.12, 3.28, 3.44], end: 4.24, audio: require('../assets/section-host/react-speak-few-2-v1.mp3') },
      { text: "¡Vas muy bien! Escuchar es de lo más difícil, y ya lo haces.", starts: [0.16, 0.48, 0.76, 1.6, 2.12, 2.24, 2.44, 2.64, 3.0, 3.68, 3.92, 4.08, 4.24], end: 4.96, audio: require('../assets/section-host/react-speak-few-3-v1.mp3') },
    ],
    "many": [
      { text: "Entender de oído es lo que más tarda, para todos. Con paciencia, llega.", starts: [0.08, 0.6, 0.72, 1.12, 1.28, 1.48, 1.64, 1.96, 2.56, 3.04, 3.68, 3.84, 4.72], end: 5.28, audio: require('../assets/section-host/react-speak-many-1-v1.mp3') },
      { text: "Tu oído apenas se está acostumbrando. Cada vez que escuchas, avanza un poco.", starts: [0.08, 0.28, 0.72, 1.16, 1.28, 1.44, 2.48, 2.72, 2.84, 2.96, 3.6, 4.04, 4.16], end: 4.72, audio: require('../assets/section-host/react-speak-many-2-v1.mp3') },
      { text: "Costó trabajo, y no pasa nada. Escuchar se aprende escuchando.", starts: [0.08, 0.48, 1.28, 1.44, 1.64, 2.0, 2.72, 3.44, 3.6, 4.0], end: 5.04, audio: require('../assets/section-host/react-speak-many-3-v1.mp3') },
    ],
  },
  Use: {
    "perfect": [
      { text: "¡Qué pronunciación! Todo a la primera.", starts: [0.2, 0.36, 1.76, 2.08, 2.16, 2.32], end: 3.2, audio: require('../assets/section-host/react-use-perfect-1-v1.mp3') },
      { text: "¡Te entendí todo! Cada frase salió a la primera.", starts: [0.14, 0.28, 1.04, 1.76, 2.08, 2.56, 2.91, 2.96, 3.12], end: 4.0, audio: require('../assets/section-host/react-use-perfect-2-v1.mp3') },
      { text: "¡Hablaste increíble! Ni una repetición de más.", starts: [0.07, 0.8, 2.0, 2.32, 2.56, 3.16, 3.28], end: 3.84, audio: require('../assets/section-host/react-use-perfect-3-v1.mp3') },
      { text: "¡Increíble! Así se habla.", starts: [0.08, 1.6, 2.08, 2.32], end: 3.04, audio: require('../assets/section-host/react-use-perfect-4-v1.mp3') },
    ],
    "improved": [
      { text: "¡Qué avance! Al escuchar tuviste errores, y hablando, ninguno.", starts: [0.14, 0.28, 1.36, 1.52, 2.08, 2.56, 3.28, 3.36, 4.16], end: 5.12, audio: require('../assets/section-host/react-use-improved-1-v1.mp3') },
      { text: "¡Tu voz superó a tu oído! Esta vez salió todo a la primera.", starts: [0.14, 0.24, 0.56, 0.99, 1.04, 1.28, 2.16, 2.48, 2.6, 3.16, 3.32, 3.44, 3.64], end: 4.32, audio: require('../assets/section-host/react-use-improved-2-v1.mp3') },
    ],
    "few": [
      { text: "¡Muy bien! Casi todas las frases salieron a la primera.", starts: [0.08, 0.44, 1.28, 1.68, 2.08, 2.24, 2.64, 3.0, 3.12, 3.36], end: 4.08, audio: require('../assets/section-host/react-use-few-1-v1.mp3') },
      { text: "¡Qué valiente! Hablar es lo que más cuesta, y lo estás logrando.", starts: [0.14, 0.32, 1.44, 1.92, 2.04, 2.16, 2.4, 2.72, 3.44, 3.56, 3.68, 4.12], end: 4.96, audio: require('../assets/section-host/react-use-few-2-v1.mp3') },
      { text: "¡Buen trabajo! Unas frases pidieron otro intento, y así se mejora.", starts: [0.16, 0.4, 1.6, 1.92, 2.4, 2.88, 3.16, 3.84, 4.0, 4.4, 4.56], end: 5.28, audio: require('../assets/section-host/react-use-few-3-v1.mp3') },
    ],
    "many": [
      { text: "Hablar cuesta trabajo, y tú no te rendiste. Eso es lo que más cuenta.", starts: [0.08, 0.48, 0.88, 1.84, 2.08, 2.48, 2.64, 2.8, 3.76, 4.04, 4.16, 4.36, 4.52, 4.8], end: 5.52, audio: require('../assets/section-host/react-use-many-1-v1.mp3') },
      { text: "Las frases pidieron varios intentos, y cada uno afinó tu voz.", starts: [0.08, 0.32, 0.72, 1.28, 1.96, 2.56, 2.76, 3.2, 3.52, 4.08, 4.24], end: 4.88, audio: require('../assets/section-host/react-use-many-2-v1.mp3') },
      { text: "Tu pronunciación va tomando forma. Con paciencia, cada día sale mejor.", starts: [0.15, 0.24, 0.96, 1.12, 1.76, 2.4, 2.6, 3.48, 3.84, 4.16, 4.48], end: 5.2, audio: require('../assets/section-host/react-use-many-3-v1.mp3') },
    ],
  },
};

/** The end of a lesson when the live coach cannot speak, and the end of the unit. */
export const LESSON_CLOSINGS: Readonly<Record<string, readonly SectionHostVoice[]>> = {
  "perfect": [
    { text: "¡Lección perfecta! Disfruta este momento, que te lo ganaste.", starts: [0.08, 0.64, 1.92, 2.52, 2.88, 3.44, 3.56, 3.68, 3.84], end: 4.72, audio: require('../assets/section-host/closing-perfect-1-v1.mp3') },
    { text: "¡Todo a la primera! Hoy te luciste.", starts: [0.07, 0.43, 0.48, 0.64, 1.6, 1.92, 2.08], end: 3.28, audio: require('../assets/section-host/closing-perfect-2-v1.mp3') },
  ],
  "passed": [
    { text: "¡Lo lograste! Hoy sabes más inglés que ayer.", starts: [0.08, 0.36, 1.44, 1.68, 2.16, 2.48, 2.84, 3.12], end: 3.68, audio: require('../assets/section-host/closing-passed-1-v1.mp3') },
    { text: "¡Una lección más! Así, poco a poco, se llega muy lejos.", starts: [0.07, 0.32, 0.8, 1.68, 2.32, 2.6, 2.72, 3.28, 3.44, 4.0, 4.32], end: 5.12, audio: require('../assets/section-host/closing-passed-2-v1.mp3') },
  ],
  "keep": [
    { text: "Hoy costó, y también cuenta. Repasa tus errores y vas a ver cómo mejoras.", starts: [0.07, 0.32, 1.12, 1.28, 1.76, 2.64, 3.08, 3.28, 3.84, 3.92, 4.12, 4.24, 4.56, 4.96], end: 5.76, audio: require('../assets/section-host/closing-keep-1-v1.mp3') },
    { text: "No te desanimes: es un maratón. Repasa lo que falló y vuelve a intentarlo.", starts: [0.16, 0.32, 0.52, 1.44, 1.64, 1.76, 2.8, 3.24, 3.36, 3.56, 4.04, 4.2, 4.58, 4.78], end: 5.44, audio: require('../assets/section-host/closing-keep-2-v1.mp3') },
  ],
  "unit-1": [
    { text: "¡Terminaste la Unidad uno! Ya presentas a una familia, dices qué hace cada quien y preguntas quién es. En la Unidad dos sales a la calle: lugares, objetos, números y colores. ¡Te espero!", starts: [0.14, 0.6, 0.72, 1.2, 2.0, 2.16, 2.6, 2.72, 3.01, 3.68, 4.08, 4.2, 4.44, 4.72, 5.12, 5.32, 5.76, 6.0, 6.64, 6.8, 6.88, 7.28, 7.68, 7.96, 8.08, 8.2, 8.88, 9.52, 10.4, 10.88, 11.04, 11.84, 11.92], end: 12.64, audio: require('../assets/section-host/closing-unit-1-1-v1.mp3') },
  ],
};
