import AsyncStorage from '@react-native-async-storage/async-storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Alert,
  BackHandler,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as Updates from 'expo-updates';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getLessonProgress, getLessons } from '../api';
import { localResultProgress, mergeCourseProgress } from '../lessonResult';
import { lessonResults, syncLocalLessonResults } from '../localLessonResults';
import { subscribeAccountSync } from '../accountSync';
import { PlayfulLoading } from '../components/PlayfulLoading';
import { LessonPracticeEntry } from '../components/LessonPracticeEntry';
import { practiceAvailable } from '../lessonPractice';
import { useConnectivity } from '../hooks/useConnectivity';
import { setDiagnosticContext } from '../diagnostics';
import { lessonImageSource } from '../lessonImageSources';
import { packedLessonImageReady } from '../packedLessonImages';
import { CourseDownloadBanner, useContentDownloadsVersion } from '../components/CourseDownloadBanner';
import { ui, type TargetLanguage } from '../uiText';
import { UiLanguageContext, targetLanguageForCourse, uiLanguageForCourse, type UiLanguage } from '../uiLanguage';
import { helpField } from '../helpLanguage';
import { LANGUAGE_FLAGS, LANGUAGE_NATIVE_NAMES, languageName } from '../learnerLanguages';
import { getPreviewLessonMetadata, mergePreviewLessonSummaries, previewCatalogsReady, previewCourseCatalogs } from '../previewLessons';
import type { LearnerProfile, LessonProgress, LessonSummary } from '../types';
import type { PracticeWeek } from '../practiceTime';
import { colors, elevation, languageTheme, minTouchTarget, radii, spacing, typography } from '../theme';
import { LanguageThemeProvider, ScenePhoto, languageScene, unitPlace } from '../ui';
import {
  canUseEasUpdates,
  releaseVersionLabel,
  saveUpdateReceiptBeforeReload,
} from '../updates';

const VISUALS: Record<string, { image: string; description: string; color: string }> = {
  'lesson-1-people-actions': {
    image: 'man.webp',
    description: 'Conoce a cuatro personas y forma frases con he, she e is.',
    color: '#ffe8c7',
  },
  'lesson-2-pronouns': {
    image: 'boy_is_eating.webp',
    description: 'Cuatro personas avanzan de acciones a frases más largas.',
    color: '#dff4ef',
  },
  'lesson-3-two-people': {
    image: 'they_boy_girl.webp',
    description: 'They y are para hablar de dos personas.',
    color: '#e5eefb',
  },
  'lesson-4-children-siblings': {
    image: 'family_children_3x2.webp',
    description: 'La familia, los bebés y los niños.',
    color: '#ffe7bd',
  },
  'lesson-1-5-brothers-sisters-adults': {
    image: 'family_sisters_3x2.webp',
    description: 'Hermanos, hermanas y adultos.',
    color: '#e5eefb',
  },
  'lesson-5-parents-grandparents': {
    image: 'family_grandparents_3x2.webp',
    description: 'Padres, abuelos y nietos.',
    color: '#f1e4fa',
  },
  'lesson-6-family-actions': {
    image: 'family_children_playing_3x2.webp',
    description: 'Acciones útiles dentro de la familia.',
    color: '#dff4ef',
  },
  'lesson-7-is-are-not': {
    image: 'family_parents_talking_3x2.webp',
    description: 'Contrasta lo que cada persona hace y no hace.',
    color: '#ffe8c7',
  },
  'lesson-8-who': {
    image: 'a1_who_answer_parents.webp',
    description: 'Preguntas y respuestas para identificar personas.',
    color: '#e5eefb',
  },
  'lesson-1-10-pets': {
    image: 'a1_photo_u1_pets_group_v1.webp',
    description: 'Las mascotas de la familia y lo que hacen.',
    color: '#dff4ef',
  },
  'lesson-1-11-friends-people': {
    image: 'a1_photo_u1_friends_friends_v1.webp',
    description: 'Amigos, esposos, hijos y personas con sus mascotas.',
    color: '#ffe8c7',
  },
  'lesson-9-unit-review': {
    image: 'a1_u1_review_family_story.webp',
    description: 'Una historia nueva reúne personas, familia y acciones.',
    color: '#f1e4fa',
  },
  'lesson-10-family-mission': {
    image: 'a1_u1_reunion_01_people_path.webp',
    description: 'Lleva a todos a la celebración con pistas y tu voz.',
    color: '#ffe1ad',
  },
  'lesson-2-1-places-around-me': {
    image: 'a1_scene_a-library_985e108.webp',
    description: 'Lugares familiares del vecindario.',
    color: '#dff4ef',
  },
  'lesson-2-2-streets-and-transportation': {
    image: 'place_street_3x2.webp',
    description: 'Calles, puentes y transporte cotidiano.',
    color: '#dff4ef',
  },
  'lesson-2-3-common-objects': {
    image: 'a1_scene_book-next-phone_d548267.webp',
    description: 'Objetos comunes de uso diario.',
    color: '#dff4ef',
  },
  'lesson-2-4-what-is-it': {
    image: 'a1_scene_it-book_48b6205.webp',
    description: 'Pregunta e identifica objetos conocidos.',
    color: '#dff4ef',
  },
  'lesson-2-5-this-and-that': {
    image: 'a1_near-book.webp',
    description: 'Objetos cercanos y lejanos con this y that.',
    color: '#dff4ef',
  },
  'lesson-2-6-numbers-1-10': {
    image: 'a1_photo_number_card_01_v1.webp',
    description: 'Números del uno al cinco.',
    color: '#dff4ef',
  },
  'lesson-2-numbers-6-10': {
    image: 'a1_photo_number_card_06_v1.webp',
    description: 'Números del seis al diez.',
    color: '#dff4ef',
  },
  'lesson-2-7-basic-colors': {
    image: 'a1_photo_u2_red_bus_v1.webp',
    description: 'Seis colores básicos.',
    color: '#dff4ef',
  },
  'lesson-2-8-count-and-describe': {
    image: 'a1_one-red-car.webp',
    description: 'Cuenta y describe objetos por color.',
    color: '#dff4ef',
  },
  'lesson-2-these-those': {
    image: 'a1_photo_u2_these_books_v1.webp',
    description: 'Estos y esos: varias cosas cerca y lejos.',
    color: '#dff4ef',
  },
  'lesson-2-11-big-small': {
    image: 'a1_photo_u2_bigsmall_big_dog_v1.webp',
    description: 'Grande y pequeño, nuevo y usado, igual y diferente.',
    color: '#dff4ef',
  },
  'lesson-2-12-in-the-classroom': {
    image: 'a1_photo_u2_classroom_room_v1.webp',
    description: 'El salón de clases y sus cosas.',
    color: '#fdeccf',
  },
  'lesson-2-13-more-colors': {
    image: 'a1_photo_u2_morecolors_purple_v1.webp',
    description: 'Más colores, y muy grande o muy pequeño.',
    color: '#efe3fb',
  },
  'lesson-2-9-unit-2-review': {
    image: 'a1_scene_five-black-phones_734dda6.webp',
    description: 'Repaso de lugares, objetos, números, colores, estos y esos.',
    color: '#dff4ef',
  },
  'lesson-2-10-around-me-mission': {
    image: 'a1_scene_mission-park_4a508f3.webp',
    description: 'Misión de observación en el vecindario.',
    color: '#dff4ef',
  },
  'lesson-3-1-greetings-and-names': {
    image: 'a1_scene_hello-ana_e4c4db7.webp',
    description: 'Saludos, despedidas y nombres.',
    color: '#e5eefb',
  },
  'lesson-3-2-i-you-and-we': {
    image: 'a1_scene_we-ana-luis_d8d7dd2.webp',
    description: 'I, you y we según quién habla.',
    color: '#e5eefb',
  },
  'lesson-3-3-am-is-and-are': {
    image: 'a1_scene_i-reading_941304e.webp',
    description: 'Am, is y are en frases conocidas.',
    color: '#e5eefb',
  },
  'lesson-3-yes-no-questions': {
    image: 'a1_photo_u3_yes_v1.webp',
    description: 'Preguntas de sí o no con am, is y are.',
    color: '#e5eefb',
  },
  'lesson-3-4-age': {
    image: 'a1_photo_u3_age_12_girl_v1.webp',
    description: 'Edades de 11 a 15.',
    color: '#e5eefb',
  },
  'lesson-3-age-16-20': {
    image: 'a1_photo_u3_age_16_girl_v1.webp',
    description: 'Edades de 16 a 20.',
    color: '#e5eefb',
  },
  'lesson-3-5-countries-and-nationalities': {
    image: 'a1_scene_mexico-country_c17ee27.webp',
    description: 'México y Estados Unidos: ¿de dónde eres?',
    color: '#e5eefb',
  },
  'lesson-3-canada-and-spain': {
    image: 'a1_scene_canada-country_3aa8b25.webp',
    description: 'Canadá y España: país y nacionalidad.',
    color: '#e5eefb',
  },
  'lesson-3-6-professions': {
    image: 'a1_scene_teacher-ana_0e983a0.webp',
    description: 'Profesiones y trabajos comunes.',
    color: '#e5eefb',
  },
  'lesson-3-7-my-your-his-and-her': {
    image: 'a1_scene_my-book-ana_7f764c0.webp',
    description: 'Expresa a quién pertenece algo.',
    color: '#e5eefb',
  },
  'lesson-3-our-their': {
    image: 'a1_photo_u3_their_house_v1.webp',
    description: 'Our, their y el posesivo ’s.',
    color: '#e5eefb',
  },
  'lesson-3-8-have-and-has': {
    image: 'a1_scene_you-have-phone_6017478.webp',
    description: 'Have, has, mine y yours.',
    color: '#e5eefb',
  },
  'lesson-3-13-phone-address': {
    image: 'a1_photo_u3_contact_phone_0142_v1.webp',
    description: 'El número de teléfono y la dirección.',
    color: '#e5eefb',
  },
  'lesson-3-14-more-jobs': {
    image: 'a1_photo_u3_jobs_artist_v1.webp',
    description: 'Más trabajos: mesero, policía, artista y mecánica.',
    color: '#e5eefb',
  },
  'lesson-3-9-unit-3-review': {
    image: 'a1_scene_job-dialogue-driver_acd1aee.webp',
    description: 'Repaso de información personal.',
    color: '#e5eefb',
  },
  'lesson-3-10-introduction-mission': {
    image: 'a1_scene_car-luis_d3399da.webp',
    description: 'Misión para presentarte y conocer a alguien.',
    color: '#e5eefb',
  },
  'lesson-4-1-rooms-at-home': {
    image: 'a1_photo_u4_adults_living_room_v1.webp',
    description: 'La casa y sus habitaciones.',
    color: '#f1e4fa',
  },
  'lesson-4-2-furniture-and-home-objects': {
    image: 'a1_scene_bed_fefe239.webp',
    description: 'Muebles y objetos del hogar.',
    color: '#f1e4fa',
  },
  'lesson-4-3-where-things-are': {
    image: 'a1_scene_book-on-table_af51f18.webp',
    description: 'Ubica objetos dentro de la casa.',
    color: '#f1e4fa',
  },
  'lesson-4-4-there-is-and-there-are': {
    image: 'a1_photo_u4_three_books_on_table_v1.webp',
    description: 'Describe lo que hay en una habitación.',
    color: '#f1e4fa',
  },
  'lesson-4-5-morning-routine': {
    image: 'a1_scene_mission-brush_101d93f.webp',
    description: 'Acciones de la rutina de la mañana.',
    color: '#f1e4fa',
  },
  'lesson-4-6-everyday-verbs': {
    image: 'a1_scene_ana-go-school_83ace0e.webp',
    description: 'Acciones frecuentes de todos los días.',
    color: '#f1e4fa',
  },
  'lesson-4-7-simple-present': {
    image: 'a1_scene_he-working_060cda8.webp',
    description: 'Rutinas de todos los días: primero y luego.',
    color: '#f1e4fa',
  },
  'lesson-4-do-you-questions': {
    image: 'a1_photo_u4_yes_i_do_v1.webp',
    description: 'Preguntas con Do you...? y respuestas cortas.',
    color: '#f1e4fa',
  },
  'lesson-4-8-days-and-time': {
    image: 'a1_photo_u4_day_monday_v1.webp',
    description: 'Los días de la semana y hoy.',
    color: '#f1e4fa',
  },
  'lesson-4-what-time-is-it': {
    image: 'a1_time_photo_clock_07_v4.webp',
    description: 'Pregunta la hora y distingue las partes del día.',
    color: '#f1e4fa',
  },
  'lesson-4-11-everyday-verbs': {
    image: 'a1_photo_u4_verbs_make_breakfast_v1.webp',
    description: 'Hacer, ver, usar, encontrar, dar y venir.',
    color: '#f1e4fa',
  },
  'lesson-4-12-tomorrow-week': {
    image: 'a1_photo_u4_calendar_week_v1.webp',
    description: 'Mañana, la semana, el mes y el año.',
    color: '#f1e4fa',
  },
  'lesson-4-13-months-january-to-june': {
    image: 'a1_photo_u4_month_03_march_v1.webp',
    description: 'Los meses: de enero a junio.',
    color: '#e3f1fb',
  },
  'lesson-4-14-months-july-to-december': {
    image: 'a1_photo_u4_birthday_ana_v1.webp',
    description: 'Los meses: de julio a diciembre, y el cumpleaños.',
    color: '#fbe9e3',
  },
  'lesson-4-15-more-at-home': {
    image: 'a1_photo_u4_morehome_garden_v1.webp',
    description: 'Más partes y cosas de la casa.',
    color: '#e6f5e1',
  },
  'lesson-4-9-unit-4-review': {
    image: 'a1_scene_bedroom_009e058.webp',
    description: 'Repaso del hogar y la vida diaria.',
    color: '#f1e4fa',
  },
  'lesson-4-10-my-day-mission': {
    image: 'a1_scene_mission-sequence-school-study_cefe12b.webp',
    description: 'Misión para contar un día completo.',
    color: '#f1e4fa',
  },
  'lesson-5-1-fruits': {
    image: 'a1_photo_u5_fruit_on_table_v1.webp',
    description: 'Frutas comunes, colores y cantidades.',
    color: '#ffe8c7',
  },
  'lesson-5-2-food-and-drinks': {
    image: 'a1_photo_u5_food_on_table_v1.webp',
    description: 'Comida frecuente: pan, arroz, huevos, pollo y pescado.',
    color: '#ffe8c7',
  },
  'lesson-5-drinks': {
    image: 'a1_photo_u5_grandmother_drinking_tea_v1.webp',
    description: 'Bebidas: agua, leche, jugo, café y té.',
    color: '#ffe8c7',
  },
  'lesson-5-3-food-quantities': {
    image: 'a1_photo_u5_luis_how_many_v1.webp',
    description: 'Pregunta cuántos hay y usa some.',
    color: '#ffe8c7',
  },
  'lesson-5-4-likes-and-dislikes': {
    image: 'a1_photo_u5_luis_me_too_v1.webp',
    description: 'Gustos, disgustos y Me too.',
    color: '#ffe8c7',
  },
  'lesson-5-5-wants-and-needs': {
    image: 'a1_scene_needs-water_60aec53.webp',
    description: 'Expresa lo que quieres o necesitas.',
    color: '#ffe8c7',
  },
  'lesson-5-6-meals': {
    image: 'a1_scene_breakfast_9e3a822.webp',
    description: 'Desayuno, comida y cena.',
    color: '#ffe8c7',
  },
  'lesson-5-7-prices': {
    image: 'a1_scene_apple-1_ac43e97.webp',
    description: 'Pregunta y comprende precios sencillos.',
    color: '#ffe8c7',
  },
  'lesson-5-8-ordering-politely': {
    image: 'a1_scene_server-hands-drink_9f32830.webp',
    description: 'Pide bebidas con frases amables.',
    color: '#ffe8c7',
  },
  'lesson-5-can-i-have': {
    image: 'a1_photo_u5_ana_yes_please_v1.webp',
    description: 'Pide con Can I have...? y responde con cortesía.',
    color: '#ffe8c7',
  },
  'lesson-5-11-buying-things': {
    image: 'a1_photo_u5_buying_buy_bread_v1.webp',
    description: 'Comprar, pagar, el precio, barato y caro.',
    color: '#ffe8c7',
  },
  'lesson-5-12-numbers-30-100': {
    image: 'a1_photo_u5_tens_card_50_v1.webp',
    description: 'Los números del treinta al cien.',
    color: '#ffe8c7',
  },
  'lesson-5-13-more-food': {
    image: 'a1_photo_u5_morefood_sandwich_v1.webp',
    description: 'Más comida: carne, queso, verduras y más.',
    color: '#fdebd3',
  },
  'lesson-5-14-at-the-table': {
    image: 'a1_photo_u5_table_cup_of_tea_v1.webp',
    description: 'En la mesa: taza, vaso, botella y plato.',
    color: '#e3eefb',
  },
  'lesson-5-9-unit-5-review': {
    image: 'a1_scene_i-do-not-like-fish_25804e6.webp',
    description: 'Repaso de comida, compras y preferencias.',
    color: '#ffe8c7',
  },
  'lesson-5-10-cafe-mission': {
    image: 'a1_scene_juice-please-thank-you_3a701af.webp',
    description: 'Misión completa en una cafetería.',
    color: '#ffe8c7',
  },
  'lesson-6-1-buildings-and-services': {
    image: 'a1_photo_u6_story_mall_v1.webp',
    description: 'Lugares, servicios y una visita familiar por la ciudad.',
    color: '#dff4ef',
  },
  'lesson-6-2-transportation': {
    image: 'a1_photo_u6_story_airplane_v1.webp',
    description: 'Autobús, tren, taxi, avión, barco y caminar.',
    color: '#dff4ef',
  },
  'lesson-6-going-places': {
    image: 'a1_photo_u6_story_ana_luis_going_v1.webp',
    description: 'Pregunta adónde va alguien y explica tu destino.',
    color: '#dff4ef',
  },
  'lesson-6-more-places': {
    image: 'a1_photo_u6_story_hotel_v1.webp',
    description: 'Hotel, museo, cine, correos, parada y aeropuerto.',
    color: '#dff4ef',
  },
  'lesson-6-a-trip-to-the-mall': {
    image: 'a1_photo_u6_story_ana_bus_on_v1.webp',
    description: 'Completa un viaje: subir, bajar, caminar y regresar.',
    color: '#dff4ef',
  },
  'lesson-6-3-where-is-it': {
    image: 'a1_photo_u6_story_neighborhood_between_v1.webp',
    description: 'Ubica lugares cerca, lejos, junto a otros y enfrente.',
    color: '#dff4ef',
  },
  'lesson-6-4-location-words': {
    image: 'a1_photo_u6_story_sides_mall_pharmacy_v1.webp',
    description: 'Encuentra un lugar a la izquierda o a la derecha.',
    color: '#dff4ef',
  },
  'lesson-6-5-simple-directions': {
    image: 'a1_photo_u6_story_route_straight_v1.webp',
    description: 'Sigue una ruta paso a paso hasta el museo.',
    color: '#dff4ef',
  },
  'lesson-6-6-can-and-cannot': {
    image: 'a1_photo_u6_story_crossing_alternative_v2.webp',
    description: 'Encuentra una alternativa cuando un cruce está cerrado.',
    color: '#dff4ef',
  },
  'lesson-6-7-simple-requests': {
    image: 'a1_photo_u6_story_help_second_yes_v1.webp',
    description: 'Pide ayuda, escucha las indicaciones y llega a tu destino.',
    color: '#dff4ef',
  },
  'lesson-6-which-bus': {
    image: 'a1_photo_u6_story_bus_choice_v1.webp',
    description: 'Elige el autobús, compra un boleto y sigue las paradas.',
    color: '#dff4ef',
  },
  'lesson-6-8-schedules': {
    image: 'a1_photo_u6_story_train_schedule_v2.webp',
    description: 'Pregunta a qué hora sale y llega el transporte.',
    color: '#dff4ef',
  },
  'lesson-6-13-in-the-city': {
    image: 'a1_photo_u6_city_city_v1.webp',
    description: 'En la ciudad: ciudad, pueblo, mercado y mapa.',
    color: '#dff4ef',
  },
  'lesson-6-9-unit-6-review': {
    image: 'a1_photo_u6_story_review_boat_on_v1.webp',
    description: 'Une lo aprendido en tres viajes nuevos por la ciudad.',
    color: '#dff4ef',
  },
  'lesson-6-10-town-mission': {
    image: 'a1_photo_u6_story_mission_kickoff_v2.webp',
    description: 'Llega al museo y ayuda a otro visitante a encontrarlo.',
    color: '#dff4ef',
  },
  'lesson-7-1-the-body': {
    image: 'a1_photo_u7_body_body_title_v1.webp',
    description: 'Partes comunes del cuerpo.',
    color: '#f1e4fa',
  },
  'lesson-7-2-feelings-and-needs': {
    image: 'a1_scene_woman-tired_82a4165.webp',
    description: 'Estados, sentimientos y necesidades.',
    color: '#f1e4fa',
  },
  'lesson-7-3-clothing': {
    image: 'a1_scene_a-shirt_7a7157d.webp',
    description: 'Ropa común y sus colores.',
    color: '#f1e4fa',
  },
  'lesson-7-4-weather': {
    image: 'a1_scene_rainy_14beca1.webp',
    description: 'Condiciones básicas del clima.',
    color: '#f1e4fa',
  },
  'lesson-7-5-clothes-for-the-weather': {
    image: 'a1_scene_it-is-cold-i-need-a-jacket_181fae6.webp',
    description: 'Elige ropa adecuada para el clima.',
    color: '#f1e4fa',
  },
  'lesson-7-6-hobbies-and-free-time': {
    image: 'a1_scene_ana-reading_4037ade.webp',
    description: 'Pasatiempos y actividades de tiempo libre.',
    color: '#f1e4fa',
  },
  'lesson-7-7-invitations-and-responses': {
    image: 'a1_scene_do-you-want-to-watch-tv_b863d46.webp',
    description: 'Invitaciones y respuestas sencillas.',
    color: '#f1e4fa',
  },
  'lesson-7-8-help-and-important-phrases': {
    image: 'a1_scene_i-do-not-understand_d56b045.webp',
    description: 'Frases importantes para pedir ayuda.',
    color: '#f1e4fa',
  },
  'lesson-7-9-more-feelings': {
    image: 'a1_photo_u7_feelings_luis_great_v1.webp',
    description: 'Días buenos y malos; bien, enfermo, enojado y con miedo.',
    color: '#f1e4fa',
  },
  'lesson-7-11-outdoors': {
    image: 'a1_photo_u7_outdoors_mountain_v1.webp',
    description: 'Al aire libre: árbol, río, mar y montaña.',
    color: '#f1e4fa',
  },
  'lesson-7-12-farm-and-wild-animals': {
    image: 'a1_photo_u7_animals_elephant_v1.webp',
    description: 'Animales de granja y animales salvajes.',
    color: '#f1e4fa',
  },
  'lesson-7-13-sports-and-music': {
    image: 'a1_photo_u7_sports_sport_v1.webp',
    description: 'Deportes y música: pelota, equipo y guitarra.',
    color: '#f1e4fa',
  },
  'lesson-7-10-seasons': {
    image: 'a1_photo_u7_seasons_summer_v1.webp',
    description: 'Las estaciones, el sol, la lluvia y la nieve.',
    color: '#f1e4fa',
  },
  'lesson-7-9-complete-a1-review': {
    image: 'a1_scene_a-boy-a-book-a-park_b812e12.webp',
    description: 'Repaso integrado de todo el nivel A1.',
    color: '#f1e4fa',
  },
  'lesson-7-10-a1-final-mission': {
    image: 'a1_scene_my-name-my-day_d5d5c59.webp',
    description: 'Misión final con situaciones de todo el curso.',
    color: '#f1e4fa',
  },
};

const DEFAULT_VISUAL = VISUALS['lesson-1-people-actions'];
const UNIT_VISUALS: Record<string, { image: string; description: string; color: string }> = {
  'unit-1': { image: 'family_all_members_3x2.webp', description: 'Personas, familia y acciones.', color: '#ffe1ad' },
  'unit-2': { image: 'unit2_mission_two_blue_cars.webp', description: 'Lugares, objetos, números y colores.', color: '#dff4ef' },
  'unit-3': { image: 'a1_scene_job-dialogue-teacher_be7d927.webp', description: 'Presentaciones e información personal.', color: '#e5eefb' },
  'unit-4': { image: 'a1_home.webp', description: 'El hogar y la vida diaria.', color: '#f1e4fa' },
  'unit-5': { image: 'a1_apple.webp', description: 'Comida, bebidas y compras.', color: '#ffe8c7' },
  'unit-6': { image: 'a1_station.webp', description: 'La ciudad, transporte y direcciones.', color: '#dff4ef' },
  'unit-7': { image: 'a1_scene_food-the-bank-it-is-sunny_6a1f116.webp', description: 'Necesidades diarias e integración A1.', color: '#f1e4fa' },
};
type Props = {
  profile: LearnerProfile;
  onHome: () => void;
  onOpenLesson: (lessonId: string, previouslyCompleted: boolean) => void;
  onViewProfile: () => void;
  onSignOut: () => void;
  onOpenQA?: () => void;
  /** The learner's active target language: the home shows only its courses (2026-11-28). */
  activeTarget?: TargetLanguage | null;
  /** The learner's help language for the active target. */
  helpLanguage?: UiLanguage;
  /** Leaves this language's session for the language menu (2026-11-29). */
  onOpenLanguageMenu?: () => void;
  /** This week's daily goal for the active language (2026-11-28). */
  practiceWeek?: PracticeWeek | null;
};

function lessonName(lesson: LessonSummary, lang?: UiLanguage | null): string {
  const previewLesson = getPreviewLessonMetadata(lesson.id);
  const number = previewLesson?.sub_lesson_id || lesson.sub_lesson_id || '';
  const title = helpField(previewLesson, 'sub_lesson_title', lang)
    || helpField(lesson, 'sub_lesson_title', lang)
    || helpField(previewLesson, 'title', lang)
    || helpField(lesson, 'title', lang)
    || lesson.title;
  return `${number} ${title}`.trim();
}

function unitName(lesson?: LessonSummary, lang?: UiLanguage | null): string {
  const title = helpField(lesson, 'unit_title', lang) || 'People, Family, and Actions';
  // A translated title may say "Unidad 1:" instead of "Unit 1:".
  return title.replace(/^(Unit|Unidad|Einheit|Unité)\s+\d+\s*:\s*/i, '');
}

function lessonVisual(lesson?: LessonSummary, lang?: UiLanguage | null) {
  if (!lesson) return DEFAULT_VISUAL;
  const established = VISUALS[lesson.id] || UNIT_VISUALS[lesson.unit_id || 'unit-1'];
  if (established) return established;
  const content = getPreviewLessonMetadata(lesson.id);
  const firstImage = content?.cards.flatMap(card => [card.prompt_image_url,
    ...(card.audio_turns || []).map(turn => turn.image_url), ...card.options.map(option => option.image_url)])
    .find(image => Boolean(image));
  return { ...DEFAULT_VISUAL, image: (firstImage || lesson.thumbnail_image_url)?.split('/').pop() || DEFAULT_VISUAL.image,
    description: helpField(content, 'goal', lang) || helpField(lesson, 'description', lang)
      || helpField(lesson, 'unit_title', lang) || '' };
}

/** A thumbnail whose course pack is still downloading shows the bundled starter art (phase 4, PR 4). */
function thumbnailSource(image: string) {
  return lessonImageSource(`/lesson-assets/${packedLessonImageReady(image) ? image : DEFAULT_VISUAL.image}`);
}

function unitNumber(lesson?: LessonSummary): number {
  const match = (lesson?.sub_lesson_id || lesson?.unit_id?.split('-').pop() || '1').match(/\d+/);
  return Number(match?.[0] || 1);
}

export function CourseScreen({
  profile, onHome, onOpenLesson, onViewProfile, onSignOut, onOpenQA,
  activeTarget, helpLanguage, onOpenLanguageMenu, practiceWeek,
}: Props) {
  const { isUpdatePending } = Updates.useUpdates();
  // Thumbnails and the download card follow downloads as they land.
  useContentDownloadsVersion();
  const currentVersion = Constants.nativeAppVersion || Updates.runtimeVersion || '1.6.0';
  const isPreviewBuild = Updates.channel === 'preview';
  const { fontScale, height: viewportHeight, width: viewportWidth } = useWindowDimensions();
  const isLandscape = viewportWidth > viewportHeight;
  const useTwoColumns = (isLandscape && viewportWidth >= 700 && fontScale <= 1.2) || viewportWidth >= 900;
  const [lessons, setLessons] = useState<LessonSummary[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const courses = useMemo(() => [...new Map(lessons.map(lesson => {
    const id = lesson.course_id || lesson.level;
    return [id, { id, title: previewCourseCatalogs.find(course => course.id === id)?.title || lesson.level }];
  })).values()].filter(course => !activeTarget || targetLanguageForCourse(course.id) === activeTarget), [activeTarget, lessons]);
  const activeCourseId = (selectedCourseId && courses.some(course => course.id === selectedCourseId)
    ? selectedCourseId : null) || courses[0]?.id;
  // The learner's help language decides the home screen's language (2026-11-28);
  // without one, the selected course's default help language (2026-11-19).
  const lang = helpLanguage || uiLanguageForCourse(activeCourseId);
  const courseLessons = useMemo(() => lessons.filter(lesson =>
    (lesson.course_id || lesson.level) === activeCourseId), [lessons, activeCourseId]);
  const isOffline = useConnectivity();
  const [practiceActive, setPracticeActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setPracticeActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  const [progressByLesson, setProgressByLesson] = useState<Record<string, LessonProgress>>({});
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadingLessonId, setLoadingLessonId] = useState('');
  const [recentLessonId, setRecentLessonId] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'downloading'>('idle');
  // The last lesson is remembered per target language; English keeps the original key.
  const recentLessonStorageKey = `course:last-lesson:${profile.userId || profile.displayName.trim().toLowerCase()}${
    activeTarget && activeTarget !== 'en' ? `:${activeTarget}` : ''}`;
  const currentLesson = useMemo(
    () => {
      const firstLessonToPass = courseLessons.find((lesson) => !progressByLesson[lesson.id]?.passed);
      if (firstLessonToPass) return firstLessonToPass;
      return courseLessons.find((lesson) => lesson.id === recentLessonId) || courseLessons[courseLessons.length - 1];
    },
    [courseLessons, progressByLesson, recentLessonId],
  );
  const currentVisual = lessonVisual(currentLesson, lang);
  // Per-language theme (2026-12-01): the accent, and upright the landmark behind the header.
  const theme = languageTheme(activeTarget);
  const scene = isLandscape ? null : languageScene(activeTarget);
  const accentText = { color: theme.accent };
  const unitGroups = useMemo(() => {
    const grouped = new Map<string, LessonSummary[]>();
    for (const lesson of courseLessons) {
      const id = lesson.unit_id || `unit-${unitNumber(lesson)}`;
      grouped.set(id, [...(grouped.get(id) || []), lesson]);
    }
    return [...grouped.entries()].map(([id, unitLessons]) => ({ id, lessons: unitLessons }));
  }, [courseLessons]);
  const selectedUnit = unitGroups.find((unit) => unit.id === selectedUnitId) || null;

  const load = async () => {
    setIsLoading(true);
    setError('');
    try {
      if (profile.userId) void syncLocalLessonResults(profile.userId).catch(() => undefined);
      // Preview reads the downloaded course catalogs (phase 4, PR 4); none yet means the backend.
      await previewCatalogsReady();
      const [nextLessons, progressResult, localResults] = await Promise.all([
        getLessons().catch((loadError) => {
          const cached = mergePreviewLessonSummaries([]);
          if (!cached.length) throw loadError;
          return cached;
        }),
        profile.userId ? getLessonProgress(profile.userId).catch(() => null) : Promise.resolve(null),
        lessonResults.list(profile.userId || profile.displayName),
      ]);
      setLessons(mergePreviewLessonSummaries(nextLessons));
      setProgressByLesson(
        mergeCourseProgress(progressResult || [], localResultProgress(localResults)),
      );
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : ui(lang, 'No pudimos cargar las lecciones. Inténtalo otra vez.'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { void load(); }, [profile.userId]);
  useEffect(() => subscribeAccountSync((snapshot) => {
    if (!snapshot || snapshot.user.id !== profile.userId) return;
    void lessonResults.list(snapshot.user.id).then(results => {
      setProgressByLesson(current => mergeCourseProgress(Object.values(current), localResultProgress(results)));
    }).catch(cause => setError(cause.message));
  }), [profile.userId]);
  useEffect(() => { setDiagnosticContext({}); }, []);
  useEffect(() => {
    void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.DEFAULT);
  }, []);
  useEffect(() => {
    AsyncStorage.getItem(recentLessonStorageKey)
      .then((lessonId) => setRecentLessonId(lessonId || ''))
      .catch(() => setRecentLessonId(''));
  }, [recentLessonStorageKey]);
  const openLesson = (lessonId: string) => {
    setLoadingLessonId(lessonId);
    setRecentLessonId(lessonId);
    void AsyncStorage.setItem(recentLessonStorageKey, lessonId).catch(() => undefined);
    onOpenLesson(lessonId, Boolean(progressByLesson[lessonId]?.completed));
  };

  const openProfile = () => {
    setIsAccountMenuOpen(false);
    onViewProfile();
  };

  const openQA = () => {
    setIsAccountMenuOpen(false);
    onOpenQA?.();
  };

  const confirmSignOut = () => {
    setIsAccountMenuOpen(false);
    Alert.alert(
      ui(lang, '¿Cerrar sesión?'),
      ui(lang, 'Volverás a la pantalla de acceso. Tu progreso permanecerá guardado.'),
      [
        { style: 'cancel', text: ui(lang, 'Cancelar') },
        { onPress: onSignOut, style: 'destructive', text: ui(lang, 'Cerrar sesión') },
      ],
    );
  };

  const confirmExit = useCallback(() => {
    setIsAccountMenuOpen(false);
    Alert.alert(
      ui(lang, '¿Salir de Neoglot?'),
      ui(lang, 'Tu usuario quedará guardado para la próxima vez.'),
      [
        { style: 'cancel', text: ui(lang, 'Cancelar') },
        { onPress: () => BackHandler.exitApp(), style: 'destructive', text: ui(lang, 'Salir') },
      ],
    );
  }, [lang]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isAccountMenuOpen) {
        setIsAccountMenuOpen(false);
        return true;
      }
      if (selectedUnitId) {
        setSelectedUnitId(null);
        return true;
      }
      confirmExit();
      return true;
    });
    return () => subscription.remove();
  }, [confirmExit, isAccountMenuOpen, selectedUnitId]);

  const checkForUpdates = async () => {
    if (updateStatus !== 'idle') return;
    setIsAccountMenuOpen(false);
    if (!canUseEasUpdates) {
      Alert.alert(
        ui(lang, 'Actualizaciones en desarrollo'),
        ui(lang, 'Esta compilación recibe los cambios directamente desde Metro. Las actualizaciones instalables se comprueban en las compilaciones preview y production.'),
      );
      return;
    }
    try {
      if (isUpdatePending) {
        setUpdateStatus('downloading');
        await saveUpdateReceiptBeforeReload();
        await Updates.reloadAsync();
        return;
      }

      setUpdateStatus('checking');
      const update = await Updates.checkForUpdateAsync();
      if (!update.isAvailable) {
        setUpdateStatus('idle');
        Alert.alert(ui(lang, 'Neoglot está actualizado'), releaseVersionLabel(currentVersion));
        return;
      }

      setUpdateStatus('downloading');
      const fetchedUpdate = await Updates.fetchUpdateAsync();
      if (!fetchedUpdate.isNew) {
        setUpdateStatus('idle');
        Alert.alert(ui(lang, 'Neoglot está actualizado'), releaseVersionLabel(currentVersion));
        return;
      }
      await saveUpdateReceiptBeforeReload(fetchedUpdate.manifest.id);
      await Updates.reloadAsync();
    } catch {
      setUpdateStatus('idle');
      Alert.alert(ui(lang, 'No pudimos actualizar'), ui(lang, 'Revisa tu conexión a internet e inténtalo otra vez.'));
    }
  };

  const renderLessonRow = (lesson: LessonSummary) => {
    const visual = lessonVisual(lesson, lang);
    const globalIndex = courseLessons.findIndex((candidate) => candidate.id === lesson.id);
    const isCurrent = lesson.id === currentLesson?.id;
    const progress = progressByLesson[lesson.id];
    const isLocked = globalIndex > 0 && !progressByLesson[courseLessons[globalIndex - 1].id]?.passed;
    const status = isLocked ? ui(lang, 'Bloqueada') : progress?.passed ? ui(lang, 'Completada') : progress ? ui(lang, 'Repetir') : ui(lang, 'Disponible');
    const scoreLabel = progress
      ? ui(lang, 'Puntaje {score}/{total} ({percentage}%)', { score: progress.score, total: progress.total_cards, percentage: progress.percentage })
      : '';
    const lessonStepNumber = lesson.sub_lesson_id?.split('.')[1] || String(globalIndex + 1);
    return (
      <Pressable
        accessibilityHint={isLocked ? ui(lang, 'Completa la lección anterior con al menos 80 por ciento') : ui(lang, 'Abre esta lección')}
        accessibilityLabel={`${lessonName(lesson, lang)}. ${status}.${scoreLabel ? ` ${scoreLabel}.` : ''} ${visual.description}`}
        accessibilityRole="button"
        accessibilityState={{ disabled: isLocked }}
        disabled={isLocked}
        key={lesson.id}
        onPress={() => openLesson(lesson.id)}
        style={({ pressed }) => [
          styles.lessonRow,
          useTwoColumns ? styles.lessonRowGrid : null,
          isCurrent ? styles.lessonRowCurrent : null,
          isLocked ? styles.lessonRowLocked : null,
          pressed ? styles.pressed : null,
        ]}
      >
        <View style={[styles.lessonStep, progress?.passed ? styles.lessonStepCompleted : isCurrent ? styles.lessonStepCurrent : null]}>
          {progress?.passed ? (
            <MaterialIcons color={colors.ink.inverse} name="check" size={18} />
          ) : (
            <Text style={[styles.lessonStepText, isCurrent ? styles.lessonStepTextCurrent : null]}>{lessonStepNumber}</Text>
          )}
        </View>
        <View style={[styles.thumbnail, { backgroundColor: visual.color }]}>
          <Image resizeMode="cover" source={thumbnailSource(visual.image)} style={styles.image} />
        </View>
          <View style={styles.lessonCopy}>
          <View style={styles.lessonMeta}>
            <Text style={[
              styles.lessonStatus,
              progress?.passed
                ? styles.lessonStatusCompleted
                : isCurrent
                  ? styles.lessonStatusCurrent
                  : null,
            ]}>{status}</Text>
          </View>
          <Text numberOfLines={2} style={styles.lessonTitle}>{lessonName(lesson, lang)}</Text>
          <Text numberOfLines={1} style={progress ? styles.lessonScore : styles.lessonDescription}>{scoreLabel || visual.description}</Text>
        </View>
        {isLocked ? (
          <MaterialIcons color={colors.ink.muted} name="lock" size={20} />
        ) : loadingLessonId === lesson.id ? (
          <ActivityIndicator color={theme.accent} size="small" />
        ) : (
          <MaterialIcons color={colors.ink.muted} name="chevron-right" size={24} />
        )}
      </Pressable>
    );
  };

  return (
    <UiLanguageContext.Provider value={lang}>
    <LanguageThemeProvider target={activeTarget}>
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page}>
        {scene ? <ScenePhoto clear={0.3} fade="bottom" source={scene.hero} style={styles.scene} /> : null}
        {isPreviewBuild ? (
          <View accessibilityRole="alert" style={styles.previewBanner}>
            <MaterialIcons color={colors.action.ink} name="science" size={20} />
            <View style={styles.previewBannerCopy}>
              <Text style={styles.previewBannerTitle}>{ui(lang, 'VERSIÓN DE PRUEBA')}</Text>
              <Text style={styles.previewBannerText}>{ui(lang, 'Estos cambios todavía no se han enviado a los testers.')}</Text>
            </View>
          </View>
        ) : null}
        <View style={[styles.topBar, onOpenQA ? styles.topBarWithQA : null]}>
          <View style={[styles.brandBlock, onOpenQA ? styles.brandBlockWithQA : null]}>
            <Pressable
              accessibilityLabel={ui(lang, 'Ir a Inicio')}
              accessibilityRole="button"
              onPress={onHome}
              style={({ pressed }) => [scene ? styles.veil : null, pressed ? styles.pressed : null]}
            >
              <Image
                accessible={false}
                accessibilityIgnoresInvertColors
                resizeMode="cover"
                source={require('../../assets/neoglot-logo-trimmed.png')}
                style={styles.logo}
              />
            </Pressable>
            <View style={[styles.greetingBlock, scene ? styles.veil : null]}>
              <Text style={styles.routeLabel}>{ui(lang, 'TU RUTA DE {language}', {
                language: languageName(activeTarget || targetLanguageForCourse(activeCourseId) || 'en', lang).toUpperCase(),
              })}</Text>
              <Text numberOfLines={1} style={styles.greeting}>{profile.displayName}</Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            {onOpenLanguageMenu && activeTarget ? (
              <Pressable
                accessibilityHint={ui(lang, 'Sale de este idioma y abre el menú de idiomas')}
                accessibilityLabel={ui(lang, 'Idioma: {language}', { language: LANGUAGE_NATIVE_NAMES[activeTarget] })}
                accessibilityRole="button"
                onPress={onOpenLanguageMenu}
                style={({ pressed }) => [styles.flagButton, pressed ? styles.pressed : null]}
              >
                <Text style={styles.flagText}>{LANGUAGE_FLAGS[activeTarget]}</Text>
              </Pressable>
            ) : null}
            {onOpenQA ? (
              <Pressable
                accessibilityHint={ui(lang, 'Abre las herramientas internas de prueba')}
                accessibilityLabel="QA test"
                accessibilityRole="button"
                onPress={openQA}
                style={({ pressed }) => [styles.qaButton, pressed ? styles.pressed : null]}
              >
                <MaterialIcons color={colors.ink.secondary} name="science" size={20} />
                <Text style={styles.qaButtonLabel}>QA test</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityHint={ui(lang, 'Abre el menú de opciones')}
              accessibilityLabel={ui(lang, 'Opciones')}
              accessibilityRole="button"
              onPress={() => setIsAccountMenuOpen(true)}
              style={({ pressed }) => [styles.settingsButton, isAccountMenuOpen ? { backgroundColor: theme.accent } : null, pressed ? styles.pressed : null]}
            >
              <MaterialIcons
                color={isAccountMenuOpen ? colors.ink.inverse : theme.accent}
                name="settings"
                size={25}
              />
            </Pressable>
          </View>
        </View>

        <Modal
          animationType="fade"
          onRequestClose={() => setIsAccountMenuOpen(false)}
          transparent
          visible={isAccountMenuOpen}
        >
          <View style={styles.accountMenuBackdrop}>
            <Pressable
              accessibilityLabel={ui(lang, 'Cerrar menú de cuenta')}
              accessibilityRole="button"
              onPress={() => setIsAccountMenuOpen(false)}
              style={StyleSheet.absoluteFill}
            />
            <View
              accessibilityViewIsModal
              style={[
                styles.accountMenu,
                { maxHeight: Math.max(viewportHeight - 112, 260), width: Math.min(viewportWidth - 28, 360) },
              ]}
            >
              <View style={styles.menuPointer} />
              <ScrollView contentContainerStyle={styles.accountMenuContent} showsVerticalScrollIndicator={false}>
                <View style={styles.menuIdentity}>
                <View style={[styles.menuAvatar, { backgroundColor: theme.accent }]}>
                  <Text style={styles.menuAvatarText}>{profile.displayName.trim().charAt(0).toUpperCase() || 'P'}</Text>
                </View>
                <View style={styles.menuIdentityCopy}>
                  <Text style={styles.menuEyebrow}>{ui(lang, 'CUENTA ACTUAL')}</Text>
                  <Text numberOfLines={1} style={styles.menuName}>{profile.displayName}</Text>
                </View>
                <Pressable accessibilityLabel={ui(lang, 'Cerrar')} accessibilityRole="button" onPress={() => setIsAccountMenuOpen(false)} style={styles.menuClose}>
                  <MaterialIcons color={colors.ink.secondary} name="close" size={20} />
                </Pressable>
              </View>

              <Pressable accessibilityRole="button" onPress={openProfile} style={({ pressed }) => [styles.menuOption, pressed ? styles.menuOptionPressed : null]}>
                <View style={[styles.menuOptionMark, { backgroundColor: theme.tint }]}><MaterialIcons color={theme.ink} name="person" size={20} /></View>
                <View style={styles.menuOptionCopy}>
                  <Text style={styles.menuOptionTitle}>{ui(lang, 'Ver perfil')}</Text>
                  <Text style={styles.menuOptionDescription}>{ui(lang, 'Consulta tu información y preferencias.')}</Text>
                </View>
                <MaterialIcons color={colors.ink.muted} name="chevron-right" size={22} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ busy: updateStatus !== 'idle', disabled: updateStatus !== 'idle' }}
                disabled={updateStatus !== 'idle'}
                onPress={() => void checkForUpdates()}
                style={({ pressed }) => [
                  styles.menuOption,
                  updateStatus !== 'idle' ? styles.menuOptionDisabled : null,
                  pressed ? styles.menuOptionPressed : null,
                ]}
              >
                <View style={[styles.menuOptionMark, { backgroundColor: theme.tint }]}>
                  {updateStatus === 'idle'
                    ? <MaterialIcons color={theme.ink} name="system-update" size={20} />
                    : <ActivityIndicator color={theme.accent} size="small" />}
                </View>
                <View style={styles.menuOptionCopy}>
                  <Text style={styles.menuOptionTitle}>{ui(lang, 'Actualizar')}</Text>
                  {updateStatus === 'idle' ? (
                    <Text style={styles.menuVersion}>{releaseVersionLabel(currentVersion)}</Text>
                  ) : null}
                  <Text style={styles.menuOptionDescription}>
                    {updateStatus === 'checking'
                      ? ui(lang, 'Buscando una versión nueva…')
                      : updateStatus === 'downloading'
                        ? ui(lang, 'Instalando y reiniciando…')
                        : ui(lang, 'Busca e instala la versión más reciente.')}
                  </Text>
                </View>
                {updateStatus === 'idle' ? <MaterialIcons color={colors.ink.muted} name="chevron-right" size={22} /> : null}
              </Pressable>

              <Pressable accessibilityRole="button" onPress={confirmSignOut} style={({ pressed }) => [styles.menuOption, pressed ? styles.menuOptionPressed : null]}>
                <View style={[styles.menuOptionMark, styles.menuOptionMarkSignOut]}>
                  <MaterialIcons color={colors.action.ink} name="logout" size={20} />
                </View>
                <View style={styles.menuOptionCopy}>
                  <Text style={styles.menuOptionTitle}>{ui(lang, 'Cerrar sesión')}</Text>
                  <Text style={styles.menuOptionDescription}>{ui(lang, 'Vuelve a la pantalla de acceso.')}</Text>
                </View>
                <MaterialIcons color={colors.ink.muted} name="chevron-right" size={22} />
              </Pressable>

              <Pressable accessibilityRole="button" onPress={confirmExit} style={({ pressed }) => [styles.menuOption, styles.menuOptionExit, pressed ? styles.menuOptionPressed : null]}>
                <View style={[styles.menuOptionMark, styles.menuOptionMarkExit]}><MaterialIcons color={colors.status.error} name="exit-to-app" size={20} /></View>
                <View style={styles.menuOptionCopy}>
                  <Text style={[styles.menuOptionTitle, styles.menuOptionTitleExit]}>{ui(lang, 'Salir')}</Text>
                  <Text style={styles.menuOptionDescription}>{ui(lang, 'Cierra la app y conserva este usuario.')}</Text>
                </View>
                </Pressable>
              </ScrollView>
            </View>
          </View>
        </Modal>

        {error ? (
          <View style={styles.errorPanel}>
            <Text style={styles.error}>{ui(lang, error)}</Text>
            <Pressable accessibilityRole="button" onPress={load} style={styles.retryButton}>
              <Text style={styles.retry}>{ui(lang, 'Reintentar')}</Text>
            </Pressable>
          </View>
        ) : null}

        {isLoading && !lessons.length && !error ? (
          <View style={styles.loadingPanel}>
            <PlayfulLoading label={ui(lang, 'Preparando tus lecciones…')} />
          </View>
        ) : null}

        {currentLesson ? (
          <Pressable
            accessibilityHint={ui(lang, 'Abre la lección donde continuaste la última vez')}
            accessibilityLabel={ui(lang, 'Continuar con {name}', { name: lessonName(currentLesson, lang) })}
            accessibilityRole="button"
            onPress={() => openLesson(currentLesson.id)}
            style={({ pressed }) => [styles.continueCard, { backgroundColor: theme.accent }, pressed ? styles.pressed : null]}
          >
            <View style={[styles.continueImagePanel, { backgroundColor: currentVisual.color }]}>
              <Image
                resizeMode="cover"
                source={thumbnailSource(currentVisual.image)}
                style={styles.image}
              />
            </View>
            <View style={styles.continueCopy}>
              <Text style={styles.continueEyebrow}>{recentLessonId ? ui(lang, 'CONTINUAR APRENDIENDO') : ui(lang, 'EMPIEZA AQUÍ')}</Text>
              <Text numberOfLines={2} style={styles.continueTitle}>{lessonName(currentLesson, lang)}</Text>
              <Text numberOfLines={1} style={styles.continueDescription}>{currentVisual.description}</Text>
            </View>
            <View style={styles.continueButton}>
              {loadingLessonId === currentLesson.id ? (
                <ActivityIndicator color={colors.ink.inverse} size="small" />
              ) : (
                <MaterialIcons color={colors.ink.inverse} name="arrow-forward" size={26} />
              )}
            </View>
          </Pressable>
        ) : null}

        {activeTarget ? <CourseDownloadBanner lang={lang} target={activeTarget} /> : null}
        {practiceWeek ? (
          <View accessibilityLabel={ui(lang, 'Meta diaria')} style={styles.goalCard}>
            <View style={styles.goalRow}>
              <Text style={styles.goalTitle}>{practiceWeek.goalMet ? ui(lang, '¡Meta de hoy cumplida!') : ui(lang, 'Meta de hoy')}</Text>
              <Text style={styles.goalMinutes}>{ui(lang, '{done} de {goal} min', { done: Math.min(practiceWeek.todayMinutes, practiceWeek.goalMinutes), goal: practiceWeek.goalMinutes })}</Text>
            </View>
            <View style={styles.goalTrack}>
              <View style={[styles.goalFill, { backgroundColor: theme.accent, width: `${Math.min(100, Math.round(practiceWeek.todayMinutes / Math.max(1, practiceWeek.goalMinutes) * 100))}%` }]} />
            </View>
            <Text style={styles.goalWeek}>{ui(lang, 'Esta semana: {met} de {planned} días', { met: practiceWeek.daysMet, planned: practiceWeek.daysPlanned })}</Text>
          </View>
        ) : null}
                {courses.length > 1 ? <View accessibilityRole="tablist" style={styles.courseChoices}>
          {courses.map(course => <Pressable key={course.id} accessibilityRole="tab"
            accessibilityState={{ selected: course.id === activeCourseId }}
            onPress={() => { setSelectedCourseId(course.id); setSelectedUnitId(null); }}
            style={[styles.courseChoice, course.id === activeCourseId && { backgroundColor: theme.tint, borderColor: theme.accent }]}>
            <Text style={[styles.allUnitsButtonText, { color: course.id === activeCourseId ? theme.ink : colors.ink.secondary }]}>{course.title}</Text>
          </Pressable>)}
        </View> : null}
        {courseLessons.length ? (
          selectedUnit ? (
            <View style={styles.courseSection}>
              <Pressable accessibilityRole="button" onPress={() => setSelectedUnitId(null)} style={styles.allUnitsButton}>
                <MaterialIcons color={theme.accent} name="arrow-back" size={20} />
                <Text style={[styles.allUnitsButtonText, accentText]}>{ui(lang, 'Todas las unidades')}</Text>
              </Pressable>
              <View style={[styles.unitHeader, { backgroundColor: UNIT_VISUALS[selectedUnit.id]?.color || colors.tint.peach }]}>
                <View style={styles.unitNumber}><Text style={styles.unitNumberText}>{unitNumber(selectedUnit.lessons[0])}</Text></View>
                <View style={styles.unitCopy}>
                  <View style={styles.unitMeta}>
                    <Text style={styles.unitEyebrow}>UNIT {unitNumber(selectedUnit.lessons[0])}</Text>
                    <Text style={styles.unitLevel}>{selectedUnit.lessons[0].level}</Text>
                  </View>
                  <Text numberOfLines={2} style={styles.unitTitle}>{unitName(selectedUnit.lessons[0], lang)}</Text>
                  <Text style={styles.unitDescription}>{UNIT_VISUALS[selectedUnit.id]?.description}</Text>
                </View>
                <Text style={styles.lessonCount}>{ui(lang, '{count} lecciones', { count: selectedUnit.lessons.length })}</Text>
              </View>
              {practiceAvailable(selectedUnit.lessons[0]) ? <LessonPracticeEntry key={selectedUnit.id}
                lesson={selectedUnit.lessons[0]} scope={profile.userId + ':' + selectedUnit.id}
                active={practiceActive} disabled={isOffline || !profile.userId} /> : null}
              <View style={[styles.lessonList, useTwoColumns ? styles.lessonGrid : null]}>
                {selectedUnit.lessons.map(renderLessonRow)}
              </View>
            </View>
          ) : (
            <View style={styles.unitsSection}>
              <View style={styles.unitsHeading}>
                <View>
                  <Text style={[styles.unitsEyebrow, accentText]}>{ui(lang, 'CURSO {title}', { title: courses.find(course => course.id === activeCourseId)?.title ?? '' })}</Text>
                  <Text style={styles.unitsTitle}>{ui(lang, 'Elige una unidad')}</Text>
                </View>
                <Text style={styles.unitsCount}>{ui(lang, '{count} unidades', { count: unitGroups.length })}</Text>
              </View>
              <View style={[styles.unitCards, useTwoColumns ? styles.unitCardsWide : null]}>
                {unitGroups.map((unit) => {
                  const firstLesson = unit.lessons[0];
                  const visual = UNIT_VISUALS[unit.id] || lessonVisual(firstLesson, lang);
                  const completed = unit.lessons.filter((lesson) => progressByLesson[lesson.id]?.passed).length;
                  const isCurrentUnit = unit.id === currentLesson?.unit_id;
                  const place = activeCourseId ? unitPlace(activeCourseId, unitNumber(firstLesson)) : null;
                  return (
                    <Pressable
                      accessibilityLabel={ui(lang, 'Unit {number}. {name}. {completed} de {total} lecciones completadas.', { number: unitNumber(firstLesson), name: unitName(firstLesson, lang), completed, total: unit.lessons.length })}
                      accessibilityRole="button"
                      key={unit.id}
                      onPress={() => setSelectedUnitId(unit.id)}
                      style={({ pressed }) => [styles.unitCard, useTwoColumns ? styles.unitCardWide : null, isCurrentUnit ? { borderColor: theme.accent } : null, pressed ? styles.pressed : null]}
                    >
                      {place ? (
                        <View style={styles.unitPlace}>
                          <ScenePhoto clear={0.45} fade="bottom" into={colors.surface.card} source={place.photo} style={styles.unitPlacePhoto} />
                          <Text numberOfLines={1} style={styles.unitPlaceName}>{place.name}</Text>
                        </View>
                      ) : null}
                      <View style={styles.unitCardRow}>
                      <View style={[styles.unitCardImage, { backgroundColor: visual.color }]}>
                        <Image resizeMode="cover" source={thumbnailSource(visual.image)} style={styles.image} />
                      </View>
                      <View style={styles.unitCardCopy}>
                        <Text style={[styles.unitCardEyebrow, accentText]}>UNIT {unitNumber(firstLesson)}</Text>
                        <Text numberOfLines={2} style={styles.unitCardTitle}>{unitName(firstLesson, lang)}</Text>
                        <Text numberOfLines={2} style={styles.unitCardDescription}>{visual.description}</Text>
                        <Text style={[styles.unitCardProgress, accentText]}>{ui(lang, '{completed}/{total} completadas', { completed, total: unit.lessons.length })}</Text>
                      </View>
                      <MaterialIcons color={theme.accent} name="chevron-right" size={26} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )
        ) : null}

        <Text style={styles.aiNote}>{ui(lang, 'Las voces de práctica pueden ser generadas con IA.')}</Text>
      </ScrollView>
    </SafeAreaView>
    </LanguageThemeProvider>
    </UiLanguageContext.Provider>
  );
}

const styles = StyleSheet.create({
  courseChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  courseChoice: {
    backgroundColor: colors.surface.card, borderColor: colors.line.soft, borderRadius: radii.md, borderWidth: 2,
    justifyContent: 'center', minHeight: minTouchTarget, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
  },
  safeArea: { backgroundColor: colors.surface.page, flex: 1 },
  page: { alignSelf: 'center', gap: spacing.md, maxWidth: 1080, padding: spacing.lg, paddingBottom: spacing.xxl, width: '100%' },
  // The language's landmark behind the header and the continue card.
  scene: { height: 300, left: 0, position: 'absolute', right: 0, top: 0 },
  veil: { backgroundColor: colors.surface.veil, borderRadius: radii.md, overflow: 'hidden', paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  previewBanner: {
    alignItems: 'center',
    backgroundColor: colors.action[100],
    borderRadius: radii.md,
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  previewBannerCopy: { flex: 1, marginLeft: spacing.sm },
  previewBannerTitle: { ...typography.eyebrow, color: colors.action.ink },
  previewBannerText: { ...typography.caption, color: colors.action.ink, marginTop: 2 },
  // No white bar: the logo and the actions sit on the page, the name on its own line.
  topBar: { alignItems: 'flex-start', flexDirection: 'row', justifyContent: 'space-between' },
  brandBlock: { alignItems: 'flex-start', flex: 1, gap: spacing.sm, minWidth: 0 },
  topBarWithQA: { flexWrap: 'wrap', gap: spacing.md },
  brandBlockWithQA: { flexBasis: 240 },
  headerActions: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end', marginLeft: 'auto', maxWidth: '100%' },
  qaButton: {
    alignItems: 'center',
    backgroundColor: colors.tint.lilac,
    borderRadius: radii.md,
    flexDirection: 'row',
    flexShrink: 1,
    gap: 6,
    minHeight: minTouchTarget,
    minWidth: minTouchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  qaButtonLabel: { ...typography.label, color: colors.ink.secondary, flexShrink: 1 },
  logo: { height: 40, width: 160 },
  greetingBlock: { alignSelf: 'flex-start', maxWidth: '100%', minWidth: 0 },
  greeting: { ...typography.title, color: colors.ink.primary },
  routeLabel: { ...typography.eyebrow, color: colors.ink.secondary },
  settingsButton: {
    alignItems: 'center',
    backgroundColor: colors.surface.card,
    borderRadius: radii.pill,
    height: minTouchTarget,
    justifyContent: 'center',
    width: minTouchTarget,
    ...elevation.card,
  },
  accountMenuBackdrop: { alignItems: 'flex-end', backgroundColor: 'transparent', flex: 1, paddingRight: spacing.lg, paddingTop: 76 },
  accountMenu: { backgroundColor: colors.surface.page, borderRadius: radii.lg, overflow: 'visible', ...elevation.raised },
  accountMenuContent: { padding: spacing.md, paddingBottom: spacing.lg },
  menuPointer: { alignSelf: 'flex-end', backgroundColor: colors.surface.page, height: 14, marginRight: 16, marginTop: -6, position: 'absolute', transform: [{ rotate: '45deg' }], width: 14, zIndex: 2 },
  menuIdentity: { alignItems: 'center', flexDirection: 'row', marginBottom: spacing.sm, padding: spacing.xs },
  menuAvatar: { alignItems: 'center', borderRadius: radii.pill, height: 44, justifyContent: 'center', width: 44 },
  menuAvatarText: { ...typography.heading, color: colors.ink.inverse },
  menuIdentityCopy: { flex: 1, marginLeft: spacing.md, minWidth: 0 },
  menuEyebrow: { ...typography.eyebrow, color: colors.ink.secondary },
  menuName: { ...typography.heading, color: colors.ink.primary, marginTop: 2 },
  menuClose: { alignItems: 'center', backgroundColor: colors.surface.sunken, borderRadius: radii.pill, height: minTouchTarget, justifyContent: 'center', width: minTouchTarget },
  menuOption: {
    alignItems: 'center', backgroundColor: colors.surface.card, borderRadius: radii.md, flexDirection: 'row',
    marginTop: spacing.sm, minHeight: 60, padding: spacing.sm, ...elevation.card,
  },
  menuOptionPressed: { opacity: 0.68 },
  menuOptionDisabled: { opacity: 0.72 },
  menuOptionMark: { alignItems: 'center', borderRadius: radii.sm, height: 40, justifyContent: 'center', width: 40 },
  menuOptionMarkSignOut: { backgroundColor: colors.action[100] },
  menuOptionMarkExit: { backgroundColor: colors.status.errorTint },
  menuOptionCopy: { flex: 1, marginHorizontal: spacing.md, minWidth: 0 },
  menuOptionTitle: { ...typography.bodyStrong, color: colors.ink.primary },
  menuOptionTitleExit: { color: colors.status.error },
  menuOptionDescription: { ...typography.caption, color: colors.ink.secondary, marginTop: 2 },
  menuVersion: { ...typography.caption, color: colors.ink.secondary, marginTop: 2 },
  menuOptionExit: { marginTop: spacing.md },
  continueCard: { alignItems: 'center', borderRadius: radii.lg, flexDirection: 'row', minHeight: 112, padding: spacing.sm, ...elevation.raised },
  continueImagePanel: { borderRadius: 16, height: 88, overflow: 'hidden', width: 94 },
  continueCopy: { flex: 1, marginHorizontal: spacing.md, minWidth: 0 },
  continueEyebrow: { ...typography.eyebrow, color: colors.ink.inverse, opacity: 0.86 },
  continueTitle: { ...typography.title, color: colors.ink.inverse, marginTop: 2 },
  continueDescription: { ...typography.caption, color: colors.ink.inverse, marginTop: 2, opacity: 0.9 },
  continueButton: { alignItems: 'center', backgroundColor: colors.action[600], borderRadius: radii.pill, height: 54, justifyContent: 'center', width: 54 },
  image: { height: '100%', width: '100%' },
  unitsSection: { gap: spacing.md },
  unitsHeading: { alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.xs, paddingTop: spacing.xs },
  unitsEyebrow: { ...typography.eyebrow },
  unitsTitle: { ...typography.title, color: colors.ink.primary, marginTop: 2 },
  unitsCount: { ...typography.caption, color: colors.ink.secondary },
  unitCards: { gap: spacing.md },
  unitCardsWide: { flexDirection: 'row', flexWrap: 'wrap' },
  // The transparent border reserves the ring of the current unit.
  unitCard: { backgroundColor: colors.surface.card, borderColor: 'transparent', borderRadius: radii.lg, borderWidth: 2, ...elevation.card },
  unitCardWide: { flexGrow: 1, width: '48%' },
  // The unit's place, dissolving into the card above the thumbnail row.
  unitPlace: { height: 72 },
  unitPlacePhoto: { borderTopLeftRadius: radii.lg - 2, borderTopRightRadius: radii.lg - 2, height: 72 },
  unitPlaceName: {
    ...typography.caption, backgroundColor: colors.surface.veil, borderRadius: radii.pill, color: colors.ink.secondary,
    maxWidth: '70%', overflow: 'hidden', paddingHorizontal: spacing.sm, paddingVertical: 3, position: 'absolute', right: spacing.sm, top: spacing.sm,
  },
  unitCardRow: { alignItems: 'center', flexDirection: 'row', minHeight: 122, padding: spacing.sm },
  unitCardImage: { borderRadius: 16, height: 102, overflow: 'hidden', width: 122 },
  unitCardCopy: { flex: 1, marginHorizontal: spacing.md, minWidth: 0 },
  unitCardEyebrow: { ...typography.eyebrow },
  unitCardTitle: { ...typography.heading, color: colors.ink.primary, marginTop: 2 },
  unitCardDescription: { ...typography.caption, color: colors.ink.secondary, marginTop: 2 },
  unitCardProgress: { ...typography.label, marginTop: spacing.xs },
  courseSection: { backgroundColor: colors.surface.card, borderRadius: radii.lg, overflow: 'hidden' },
  allUnitsButton: { alignItems: 'center', backgroundColor: colors.surface.sunken, flexDirection: 'row', gap: spacing.sm, minHeight: minTouchTarget, paddingHorizontal: spacing.lg },
  allUnitsButtonText: { ...typography.label },
  unitHeader: { alignItems: 'center', backgroundColor: colors.tint.peach, flexDirection: 'row', minHeight: 98, padding: spacing.lg },
  unitNumber: { alignItems: 'center', backgroundColor: colors.surface.veil, borderRadius: radii.md, height: 56, justifyContent: 'center', width: 56 },
  unitNumberText: { ...typography.title, color: colors.action[600] },
  unitCopy: { flex: 1, marginHorizontal: spacing.md, minWidth: 0 },
  unitMeta: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  unitEyebrow: { ...typography.eyebrow, color: colors.action.ink },
  unitLevel: { ...typography.eyebrow, backgroundColor: colors.surface.veil, borderRadius: 6, color: colors.action.ink, overflow: 'hidden', paddingHorizontal: 6, paddingVertical: 2 },
  unitTitle: { ...typography.heading, color: colors.ink.primary, marginTop: 2 },
  unitDescription: { ...typography.caption, color: colors.ink.secondary, marginTop: 2 },
  lessonCount: { ...typography.caption, color: colors.action.ink },
  lessonList: { padding: spacing.sm },
  lessonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  lessonRow: {
    alignItems: 'center',
    borderBottomColor: colors.line.soft,
    borderBottomWidth: 1,
    flexDirection: 'row',
    minHeight: 88,
    paddingHorizontal: 6,
    paddingVertical: spacing.sm,
  },
  lessonRowGrid: { borderColor: colors.line.soft, borderRadius: radii.md, borderWidth: 1, flexGrow: 1, width: '48%' },
  lessonRowCurrent: { backgroundColor: colors.action[100], borderBottomWidth: 0, borderRadius: radii.md },
  lessonRowLocked: { backgroundColor: colors.surface.disabled, opacity: 0.68 },
  lessonStep: { alignItems: 'center', backgroundColor: colors.surface.sunken, borderRadius: radii.pill, height: 30, justifyContent: 'center', width: 30 },
  lessonStepCurrent: { backgroundColor: colors.action[500] },
  lessonStepCompleted: { backgroundColor: colors.status.success },
  lessonStepText: { ...typography.label, color: colors.ink.secondary },
  lessonStepTextCurrent: { color: colors.ink.inverse },
  thumbnail: { borderRadius: 13, height: 62, marginLeft: spacing.sm, overflow: 'hidden', width: 68 },
  lessonCopy: { flex: 1, marginHorizontal: spacing.sm, minWidth: 0 },
  lessonMeta: { alignItems: 'center', flexDirection: 'row', gap: spacing.sm },
  lessonStatus: { ...typography.eyebrow, color: colors.ink.muted, textTransform: 'uppercase' },
  lessonStatusCurrent: { color: colors.action[600] },
  lessonStatusCompleted: { color: colors.teal[600] },
  lessonTitle: { ...typography.bodyStrong, color: colors.ink.primary, marginTop: 2 },
  lessonDescription: { ...typography.caption, color: colors.ink.secondary, marginTop: 2 },
  lessonScore: { ...typography.label, color: colors.teal[600], marginTop: 2 },
  errorPanel: { alignItems: 'center', backgroundColor: colors.status.errorTint, borderRadius: radii.md, padding: spacing.lg },
  error: { ...typography.body, color: colors.status.error, textAlign: 'center' },
  loadingPanel: { alignItems: 'center', paddingVertical: spacing.md },
  retryButton: { alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm, minHeight: minTouchTarget, minWidth: 96 },
  retry: { ...typography.button, color: colors.status.error },
  aiNote: { ...typography.caption, color: colors.ink.muted, textAlign: 'center' },
  pressed: { opacity: 0.72 },
  goalCard: { backgroundColor: colors.surface.card, borderRadius: radii.lg, padding: spacing.lg, ...elevation.card },
  goalRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  goalTitle: { ...typography.bodyStrong, color: colors.ink.primary, flexShrink: 1 },
  goalMinutes: { ...typography.label, color: colors.ink.secondary, marginLeft: spacing.sm },
  goalTrack: { backgroundColor: colors.surface.sunken, borderRadius: radii.pill, height: 8, marginTop: spacing.sm, overflow: 'hidden' },
  goalFill: { borderRadius: radii.pill, height: 8 },
  goalWeek: { ...typography.label, color: colors.ink.secondary, marginTop: spacing.sm },
  flagButton: {
    alignItems: 'center', backgroundColor: colors.surface.card, borderRadius: radii.md,
    justifyContent: 'center', minHeight: minTouchTarget, minWidth: minTouchTarget, ...elevation.card,
  },
  flagText: { ...typography.title },
});
