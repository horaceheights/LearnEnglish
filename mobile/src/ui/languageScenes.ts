import type { ImageSourcePropType } from 'react-native';

import type { ThemedLanguage } from '../theme/languageThemes';

// Place and people photos of the per-language themes (approved 2026-12-01).
// Every file is a literal require so Metro bundles it; the test checks that each
// one exists. Heroes sit behind the course home, onboarding and the result;
// people photos sit on the language menu rows; each unit card has its own place.
export type LanguageScene = { hero: ImageSourcePropType; people: ImageSourcePropType };

export const LANGUAGE_SCENES: Readonly<Record<ThemedLanguage, LanguageScene>> = {
  en: { hero: require('../../assets/themes/hero-en.webp'), people: require('../../assets/themes/people-en.webp') },
  es: { hero: require('../../assets/themes/hero-es.webp'), people: require('../../assets/themes/people-es.webp') },
  de: { hero: require('../../assets/themes/hero-de.webp'), people: require('../../assets/themes/people-de.webp') },
  fr: { hero: require('../../assets/themes/hero-fr.webp'), people: require('../../assets/themes/people-fr.webp') },
  it: { hero: require('../../assets/themes/hero-it.webp'), people: require('../../assets/themes/people-it.webp') },
  pt: { hero: require('../../assets/themes/hero-pt.webp'), people: require('../../assets/themes/people-pt.webp') },
};

export type UnitPlace = { name: string; photo: ImageSourcePropType };

// One place per unit, in unit order, for each course.
export const UNIT_PLACES: Readonly<Record<string, readonly UnitPlace[]>> = {
  'a1': [
    { name: 'Golden Gate Bridge', photo: require('../../assets/themes/unit-a1-1.webp') },
    { name: 'Grand Canyon', photo: require('../../assets/themes/unit-a1-2.webp') },
    { name: 'Brooklyn Bridge', photo: require('../../assets/themes/unit-a1-3.webp') },
    { name: 'The White House', photo: require('../../assets/themes/unit-a1-4.webp') },
    { name: 'Hollywood Hills', photo: require('../../assets/themes/unit-a1-5.webp') },
    { name: 'Niagara Falls', photo: require('../../assets/themes/unit-a1-6.webp') },
    { name: 'Lincoln Memorial', photo: require('../../assets/themes/unit-a1-7.webp') },
  ],
  'a1-plus': [
    { name: 'Times Square', photo: require('../../assets/themes/unit-a1-plus-1.webp') },
    { name: 'Yellowstone', photo: require('../../assets/themes/unit-a1-plus-2.webp') },
    { name: 'Chicago', photo: require('../../assets/themes/unit-a1-plus-3.webp') },
    { name: 'Miami Beach', photo: require('../../assets/themes/unit-a1-plus-4.webp') },
    { name: 'Monument Valley', photo: require('../../assets/themes/unit-a1-plus-5.webp') },
    { name: 'New Orleans', photo: require('../../assets/themes/unit-a1-plus-6.webp') },
    { name: 'Seattle', photo: require('../../assets/themes/unit-a1-plus-7.webp') },
  ],
  'a2': [
    { name: 'Statue of Liberty', photo: require('../../assets/themes/unit-a2-1.webp') },
  ],
  'es-a1': [
    { name: 'Bellas Artes', photo: require('../../assets/themes/unit-es-a1-1.webp') },
    { name: 'La Minerva', photo: require('../../assets/themes/unit-es-a1-2.webp') },
    { name: 'Chichén Itzá', photo: require('../../assets/themes/unit-es-a1-3.webp') },
    { name: 'Teotihuacán', photo: require('../../assets/themes/unit-es-a1-4.webp') },
    { name: 'Tulum', photo: require('../../assets/themes/unit-es-a1-5.webp') },
    { name: 'Oaxaca', photo: require('../../assets/themes/unit-es-a1-6.webp') },
    { name: 'Xochimilco', photo: require('../../assets/themes/unit-es-a1-7.webp') },
  ],
  'es-a1-plus': [
    { name: 'Zócalo', photo: require('../../assets/themes/unit-es-a1-plus-1.webp') },
    { name: 'San Miguel de Allende', photo: require('../../assets/themes/unit-es-a1-plus-2.webp') },
  ],
  'de-a1': [
    { name: 'Neuschwanstein', photo: require('../../assets/themes/unit-de-a1-1.webp') },
    { name: 'Kölner Dom', photo: require('../../assets/themes/unit-de-a1-2.webp') },
    { name: 'Reichstag', photo: require('../../assets/themes/unit-de-a1-3.webp') },
    { name: 'Heidelberg', photo: require('../../assets/themes/unit-de-a1-4.webp') },
    { name: 'Speicherstadt', photo: require('../../assets/themes/unit-de-a1-5.webp') },
    { name: 'Rothenburg', photo: require('../../assets/themes/unit-de-a1-6.webp') },
    { name: 'Schwarzwald', photo: require('../../assets/themes/unit-de-a1-7.webp') },
  ],
  'fr-a1': [
    { name: 'Arc de Triomphe', photo: require('../../assets/themes/unit-fr-a1-1.webp') },
    { name: 'Mont-Saint-Michel', photo: require('../../assets/themes/unit-fr-a1-2.webp') },
    { name: 'Louvre', photo: require('../../assets/themes/unit-fr-a1-3.webp') },
    { name: 'Provence', photo: require('../../assets/themes/unit-fr-a1-4.webp') },
    { name: 'Chambord', photo: require('../../assets/themes/unit-fr-a1-5.webp') },
    { name: 'Nice', photo: require('../../assets/themes/unit-fr-a1-6.webp') },
    { name: 'Strasbourg', photo: require('../../assets/themes/unit-fr-a1-7.webp') },
  ],
  'it-a1': [
    { name: 'Fontana di Trevi', photo: require('../../assets/themes/unit-it-a1-1.webp') },
    { name: 'Venezia', photo: require('../../assets/themes/unit-it-a1-2.webp') },
    { name: 'Pisa', photo: require('../../assets/themes/unit-it-a1-3.webp') },
    { name: 'Firenze', photo: require('../../assets/themes/unit-it-a1-4.webp') },
    { name: 'Positano', photo: require('../../assets/themes/unit-it-a1-5.webp') },
    { name: 'Duomo di Milano', photo: require('../../assets/themes/unit-it-a1-6.webp') },
    { name: 'Toscana', photo: require('../../assets/themes/unit-it-a1-7.webp') },
  ],
  'pt-a1': [
    { name: 'Pão de Açúcar', photo: require('../../assets/themes/unit-pt-a1-1.webp') },
    { name: 'Copacabana', photo: require('../../assets/themes/unit-pt-a1-2.webp') },
    { name: 'Cataratas do Iguaçu', photo: require('../../assets/themes/unit-pt-a1-3.webp') },
    { name: 'Pelourinho', photo: require('../../assets/themes/unit-pt-a1-4.webp') },
    { name: 'Amazônia', photo: require('../../assets/themes/unit-pt-a1-5.webp') },
    { name: 'Catedral de Brasília', photo: require('../../assets/themes/unit-pt-a1-6.webp') },
    { name: 'Ouro Preto', photo: require('../../assets/themes/unit-pt-a1-7.webp') },
  ],
};

export function languageScene(target?: string | null): LanguageScene | null {
  return (target && LANGUAGE_SCENES[target as ThemedLanguage]) || null;
}

/** The place of a unit, or null for a unit that has no photo yet. */
export function unitPlace(courseId: string, unitNumber: number): UnitPlace | null {
  return UNIT_PLACES[courseId]?.[unitNumber - 1] || null;
}
