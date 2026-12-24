import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getLesson, getLessons } from '../api';
import {
  captureDiagnosticError,
  isCrashReportingConfigured,
  setDiagnosticContext,
} from '../diagnostics';
import { LANGUAGE_FLAGS, LANGUAGE_NATIVE_NAMES } from '../learnerLanguages';
import { isMissionLesson, lessonNavigationGroups } from '../missionExperience';
import { mergePreviewLessonSummaries, previewCatalogsReady, previewCourseCatalogs } from '../previewLessons';
import type { Lesson, LessonSummary } from '../types';
import type { UiLanguage } from '../uiText';

type Props = {
  onExit: () => void;
  onOpenCard: (lessonId: string, cardIndex: number) => void;
  /** Help language forced on QA lessons; null follows each course's default (2026-11-28). */
  helpLanguage?: UiLanguage | null;
  onHelpLanguageChange?: (language: UiLanguage | null) => void;
};

// QA previews any pair, including ones not yet offered, without signing up again.
const QA_HELP_CHOICES: Array<{ id: UiLanguage | null; label: string }> = [
  { id: null, label: 'Auto (según el curso)' }, { id: 'es', label: 'Español' }, { id: 'en', label: 'English' },
  { id: 'de', label: 'Deutsch' }, { id: 'fr', label: 'Français' },
];

type QaLocation = {
  lessonId: string;
  cardIndex: number;
};

// Dropdown pickers (2026-12-20): one field per level, options in a bottom sheet.
type MenuId = 'help' | 'language' | 'course' | 'unit' | 'lesson' | 'group';

type MenuOption = {
  key: string;
  label: string;
  title: string;
  detail?: string;
  selected: boolean;
  onPress: () => void;
};

type VisibleCard = {
  card: Lesson['cards'][number];
  groupPosition: number;
  index: number;
};

const nativeNames: Readonly<Record<string, string>> = LANGUAGE_NATIVE_NAMES;
const flags: Readonly<Record<string, string>> = LANGUAGE_FLAGS;
const QA_LOCATION_STORAGE_KEY = 'qa:last-location';
const CARD_ROW_HEIGHT = 76;
const CARD_ROW_GAP = 8;

function unitIdFor(lesson?: LessonSummary | Lesson | null): string {
  if (lesson?.unit_id) return lesson.unit_id;
  const number = lesson?.sub_lesson_id?.match(/^\d+/)?.[0] || '1';
  return `unit-${number}`;
}

function unitNumber(lesson?: LessonSummary | Lesson | null): string {
  return lesson?.sub_lesson_id?.match(/^\d+/)?.[0] || unitIdFor(lesson).match(/unit-(\d+)$/)?.[1] || '1';
}

function unitName(lesson?: LessonSummary | Lesson | null): string {
  return (lesson?.unit_title || `Unit ${unitNumber(lesson)}`).replace(/^Unit\s+\d+\s*:\s*/i, '');
}

function lessonNumber(lesson: LessonSummary): string {
  return lesson.sub_lesson_id || lesson.lesson_id || lesson.id;
}

function lessonName(lesson?: LessonSummary | Lesson | null): string {
  return lesson?.sub_lesson_title || lesson?.lesson_title || lesson?.title || '';
}

function validStoredLocation(value: string | null): QaLocation | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<QaLocation>;
    if (typeof parsed.lessonId !== 'string' || !Number.isInteger(parsed.cardIndex)) return null;
    return { cardIndex: Math.max(0, parsed.cardIndex || 0), lessonId: parsed.lessonId };
  } catch {
    return null;
  }
}

export function saveQaLocation(location: QaLocation) {
  return AsyncStorage.setItem(QA_LOCATION_STORAGE_KEY, JSON.stringify(location));
}

export function EngineQAScreen({ onExit, onOpenCard, helpLanguage = null, onHelpLanguageChange }: Props) {
  const [lessons, setLessons] = useState<LessonSummary[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [lastOpenedCardIndex, setLastOpenedCardIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingLessonId, setLoadingLessonId] = useState('');
  const [toolsExpanded, setToolsExpanded] = useState(false);
  const [openMenu, setOpenMenu] = useState<MenuId | null>(null);
  const [error, setError] = useState('');
  const lessonRequestIdRef = useRef(0);
  const cardListRef = useRef<FlatList<VisibleCard>>(null);
  const crashReportingConfigured = isCrashReportingConfigured();

  const chooseLesson = useCallback(async (lessonId: string, preferredCardIndex = 0) => {
    const requestId = lessonRequestIdRef.current + 1;
    lessonRequestIdRef.current = requestId;
    setLoadingLessonId(lessonId);
    setSelectedLesson(null);
    setError('');
    try {
      const lesson = await getLesson(lessonId);
      if (lessonRequestIdRef.current !== requestId) return;

      const cardIndex = Math.min(Math.max(0, preferredCardIndex), Math.max(0, lesson.cards.length - 1));
      const group = lessonNavigationGroups(lesson)
        .find(({ cardIndexes }) => cardIndexes.includes(cardIndex));
      setSelectedUnitId(unitIdFor(lesson));
      setSelectedLesson(lesson);
      setSelectedGroupId(group?.id || '');
      setLastOpenedCardIndex(cardIndex);
      void saveQaLocation({ cardIndex, lessonId }).catch(() => undefined);
    } catch (loadError) {
      if (lessonRequestIdRef.current !== requestId) return;
      captureDiagnosticError(loadError, 'qa_load_lesson', { lesson_id: lessonId });
      setError('No se pudo cargar esa lección.');
    } finally {
      if (lessonRequestIdRef.current === requestId) setLoadingLessonId('');
    }
  }, []);

  useEffect(() => {
    let active = true;
    setDiagnosticContext({ qaMode: true });

    const load = async () => {
      setIsLoading(true);
      try {
        const [backendLessons, storedValue] = await Promise.all([
          getLessons(),
          AsyncStorage.getItem(QA_LOCATION_STORAGE_KEY).catch(() => null),
          previewCatalogsReady(),
        ]);
        if (!active) return;

        const nextLessons = mergePreviewLessonSummaries(backendLessons);
        setLessons(nextLessons);
        const storedLocation = validStoredLocation(storedValue);
        const targetLesson = nextLessons.find((lesson) => lesson.id === storedLocation?.lessonId)
          || nextLessons[0];
        if (!targetLesson) {
          setError('No hay lecciones disponibles para QA.');
          return;
        }

        setSelectedUnitId(unitIdFor(targetLesson));
        setSelectedCourseId(targetLesson.course_id || targetLesson.level);
        await chooseLesson(
          targetLesson.id,
          storedLocation?.lessonId === targetLesson.id ? storedLocation.cardIndex : 0,
        );
      } catch (loadError) {
        if (!active) return;
        captureDiagnosticError(loadError, 'qa_load_lessons');
        setError('No se pudo cargar la lista de lecciones.');
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
      lessonRequestIdRef.current += 1;
    };
  }, [chooseLesson]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onExit();
      return true;
    });

    return () => subscription.remove();
  }, [onExit]);

  const courses = useMemo(() => [...new Map(lessons.map(lesson => {
    const id = lesson.course_id || lesson.level;
    const catalog = previewCourseCatalogs.find(course => course.id === id);
    // Language + level pickers (2026-12-24): the level is the course title without its language.
    const language = catalog?.targetLanguage || 'en';
    const title = catalog?.title || lesson.level;
    const level = title.replace(nativeNames[language] || '', '').trim() || title;
    return [id, { id, language, level, title }];
  })).values()], [lessons]);
  const selectedLanguage = courses.find(course => course.id === selectedCourseId)?.language || '';
  const languages = [...new Set(courses.map(course => course.language))];
  const languageLabel = (language: string) =>
    `${flags[language] || ''} ${nativeNames[language] || language}`.trim();
  const levelCourses = courses.filter(course => course.language === selectedLanguage);
  const courseLessons = useMemo(() => lessons.filter(lesson =>
    (lesson.course_id || lesson.level) === selectedCourseId), [lessons, selectedCourseId]);
  const unitGroups = useMemo(() => {
    const grouped = new Map<string, LessonSummary[]>();
    for (const lesson of courseLessons) {
      const unitId = unitIdFor(lesson);
      grouped.set(unitId, [...(grouped.get(unitId) || []), lesson]);
    }
    return [...grouped.entries()].map(([id, unitLessons]) => ({ id, lessons: unitLessons }));
  }, [courseLessons]);
  const selectedUnitLessons = useMemo(
    () => unitGroups.find((unit) => unit.id === selectedUnitId)?.lessons || [],
    [selectedUnitId, unitGroups],
  );
  const activeLessonId = loadingLessonId || selectedLesson?.id || '';
  const selectedLessonSummary = lessons.find((lesson) => lesson.id === activeLessonId) || null;
  const missionExperience = isMissionLesson(selectedLesson);
  const navigationGroups = useMemo(
    () => lessonNavigationGroups(selectedLesson),
    [selectedLesson],
  );
  const selectedGroup = navigationGroups.find((group) => group.id === selectedGroupId) || null;
  const selectedGroupPosition = navigationGroups.findIndex((group) => group.id === selectedGroupId);
  const visibleCards = useMemo<VisibleCard[]>(
    () => (selectedGroup?.cardIndexes || []).flatMap((index, groupPosition) => {
      const card = selectedLesson?.cards[index];
      return card ? [{ card, groupPosition, index }] : [];
    }),
    [selectedGroup, selectedLesson],
  );
  const selectedCardPosition = visibleCards.findIndex(({ index }) => index === lastOpenedCardIndex);

  useEffect(() => {
    if (selectedCardPosition < 0 || !visibleCards.length) return undefined;
    const timer = setTimeout(() => {
      cardListRef.current?.scrollToIndex({
        animated: false,
        index: selectedCardPosition,
        viewPosition: 0.2,
      });
    }, 60);
    return () => clearTimeout(timer);
  }, [selectedCardPosition, selectedGroupId, selectedLesson?.id, visibleCards.length]);

  const chooseUnit = (unitId: string) => {
    const firstLesson = unitGroups.find((unit) => unit.id === unitId)?.lessons[0];
    setSelectedUnitId(unitId);
    if (firstLesson) void chooseLesson(firstLesson.id);
  };

  const chooseCourse = (courseId: string) => {
    const firstLesson = lessons.find(lesson => (lesson.course_id || lesson.level) === courseId);
    setSelectedCourseId(courseId);
    setSelectedUnitId(firstLesson ? unitIdFor(firstLesson) : '');
    if (firstLesson) void chooseLesson(firstLesson.id);
  };

  const chooseGroup = (groupId: string) => {
    if (!selectedLesson) return;
    const firstCardIndex = navigationGroups
      .find((group) => group.id === groupId)
      ?.cardIndexes[0];
    if (firstCardIndex === undefined) return;
    setSelectedGroupId(groupId);
    setLastOpenedCardIndex(firstCardIndex);
    void saveQaLocation({ cardIndex: firstCardIndex, lessonId: selectedLesson.id }).catch(() => undefined);
  };

  const openCard = (cardIndex: number) => {
    if (!selectedLesson) return;
    setLastOpenedCardIndex(cardIndex);
    void saveQaLocation({ cardIndex, lessonId: selectedLesson.id }).catch(() => undefined);
    onOpenCard(selectedLesson.id, cardIndex);
  };

  const groupSingular = missionExperience ? 'capítulo' : 'etapa';
  const groupPlural = missionExperience ? 'capítulos' : 'etapas';
  const groupReference = missionExperience ? 'este capítulo' : 'esta etapa';

  const menus: Record<MenuId, { title: string; options: MenuOption[] }> = {
    help: {
      title: 'Idioma de ayuda',
      options: QA_HELP_CHOICES.map(choice => ({
        key: choice.label,
        label: `Idioma de ayuda ${choice.label}`,
        title: choice.label,
        selected: helpLanguage === choice.id,
        onPress: () => onHelpLanguageChange?.(choice.id),
      })),
    },
    language: {
      title: 'Idioma',
      options: languages.map(language => ({
        key: language,
        label: `Idioma ${nativeNames[language] || language}`,
        title: languageLabel(language),
        detail: `${courses.filter(course => course.language === language).length} niveles`,
        selected: selectedLanguage === language,
        onPress: () => {
          const first = courses.find(course => course.language === language);
          if (first && language !== selectedLanguage) chooseCourse(first.id);
        },
      })),
    },
    course: {
      title: 'Nivel',
      options: levelCourses.map(course => ({
        key: course.id,
        label: `Curso ${course.title}`,
        title: course.level,
        selected: selectedCourseId === course.id,
        onPress: () => chooseCourse(course.id),
      })),
    },
    unit: {
      title: 'Unidad',
      options: unitGroups.map((unit) => {
        const firstLesson = unit.lessons[0];
        return {
          key: unit.id,
          label: `Unidad ${unitNumber(firstLesson)}. ${unitName(firstLesson)}. ${unit.lessons.length} lecciones.`,
          title: `Unidad ${unitNumber(firstLesson)} · ${unitName(firstLesson)}`,
          detail: `${unit.lessons.length} lecciones`,
          selected: selectedUnitId === unit.id,
          onPress: () => chooseUnit(unit.id),
        };
      }),
    },
    lesson: {
      title: 'Lección',
      options: selectedUnitLessons.map((lesson) => ({
        key: lesson.id,
        label: `${lessonNumber(lesson)}. ${lessonName(lesson)}`,
        title: `${lessonNumber(lesson)} · ${lessonName(lesson)}`,
        selected: activeLessonId === lesson.id,
        onPress: () => void chooseLesson(lesson.id),
      })),
    },
    group: {
      title: missionExperience ? 'Capítulo' : 'Etapa',
      options: navigationGroups.map((group, groupIndex) => {
        const count = group.cardIndexes.length;
        return {
          key: group.id,
          label: `${missionExperience ? `Capítulo ${groupIndex + 1}.` : 'Etapa'} ${group.label}. ${count} tarjetas.${group.description ? ` ${group.description}` : ''}`,
          title: missionExperience ? `${groupIndex + 1} · ${group.label}` : group.label,
          detail: `${count} tarjetas`,
          selected: selectedGroupId === group.id,
          onPress: () => chooseGroup(group.id),
        };
      }),
    },
  };
  const activeMenu = openMenu ? menus[openMenu] : null;

  const field = (menu: MenuId, step: string, meta: string, value: string, busy = false) => (
    <Pressable
      accessibilityLabel={`Elegir ${menus[menu].title.toLowerCase()}`}
      accessibilityRole="button"
      accessibilityState={{ busy, expanded: openMenu === menu }}
      accessibilityValue={{ text: value }}
      onPress={() => setOpenMenu(menu)}
      style={styles.field}
    >
      <View style={styles.fieldCopy}>
        <View style={styles.fieldHeading}>
          <Text style={styles.stepLabel}>{step}</Text>
          <Text style={styles.navigatorCount}>{meta}</Text>
        </View>
        <Text numberOfLines={1} style={styles.fieldValue}>{value || '…'}</Text>
      </View>
      {busy
        ? <ActivityIndicator color="#67418c" size="small" />
        : <Text style={styles.fieldArrow}>▾</Text>}
    </Pressable>
  );

  const navigator = (
    <View style={styles.listHeader}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>INTERNAL TESTING</Text>
          <Text accessibilityRole="header" style={styles.title}>Engine QA</Text>
          <Text style={styles.subtitle}>Ve directo a cualquier ubicación del curso.</Text>
        </View>
        <Pressable
          accessibilityLabel="Volver al inicio"
          accessibilityRole="button"
          onPress={onExit}
          style={styles.exitButton}
        >
          <Text style={styles.exitText}>← Inicio</Text>
        </Pressable>
      </View>

      {onHelpLanguageChange ? (
        <View style={styles.standaloneField}>
          {field('help', 'IDIOMA DE AYUDA', 'solo en QA', QA_HELP_CHOICES.find(choice => choice.id === helpLanguage)?.label || '')}
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: toolsExpanded }}
        onPress={() => setToolsExpanded((expanded) => !expanded)}
        style={styles.toolsToggle}
      >
        <View style={styles.toolsCopy}>
          <Text style={styles.toolsTitle}>Herramientas QA</Text>
          <Text style={styles.toolsStatus}>
            Reportes {crashReportingConfigured ? 'activos' : 'pendientes'} · instrucciones y prueba Sentry
          </Text>
        </View>
        <Text style={styles.toolsArrow}>{toolsExpanded ? '−' : '+'}</Text>
      </Pressable>

      {toolsExpanded ? (
        <View style={styles.toolsPanel}>
          <Text style={styles.instructionsTitle}>Flujo recomendado</Text>
          <Text style={styles.instructionsText}>
            Elige idioma, nivel, unidad, lección, {groupSingular} y tarjeta. Dentro de la lección usa Anterior, Reiniciar,
            Siguiente y Auto para probar cada transición; « y » cambian de lección.
          </Text>
          <View style={styles.reportingPanel}>
            <View style={styles.reportingCopy}>
              <Text style={styles.reportingTitle}>Reportes de errores</Text>
              <Text style={styles.reportingStatus}>
                {crashReportingConfigured ? 'Activo · Sentry conectado' : 'Pendiente · falta conectar Sentry'}
              </Text>
            </View>
            <Pressable
              accessibilityHint="Envía un error de prueba sin cerrar la aplicación"
              accessibilityLabel="Probar reporte de errores"
              accessibilityRole="button"
              disabled={!crashReportingConfigured}
              onPress={() => {
                captureDiagnosticError(new Error('SpanGlish QA diagnostic test'), 'qa_sentry_test');
                Alert.alert('Reporte enviado', 'Busca “SpanGlish QA diagnostic test” en Sentry.');
              }}
              style={[
                styles.reportingButton,
                !crashReportingConfigured ? styles.reportingButtonDisabled : null,
              ]}
            >
              <Text style={styles.reportingButtonText}>Enviar prueba</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.navigatorPanel}>
        {languages.length > 1
          ? field('language', 'IDIOMA', `${languages.length} idiomas`, languageLabel(selectedLanguage))
          : null}
        {courses.length > 1
          ? field('course', 'NIVEL', `${levelCourses.length} niveles`, courses.find(course => course.id === selectedCourseId)?.level || '')
          : null}
        {field('unit', '1 · UNIDAD', `${unitGroups.length} unidades`,
          selectedUnitLessons[0] ? `Unidad ${unitNumber(selectedUnitLessons[0])} · ${unitName(selectedUnitLessons[0])}` : '')}
        {field('lesson', '2 · LECCIÓN', `${selectedUnitLessons.length} lecciones · ${selectedLesson?.cards.length || '…'} tarjetas`,
          selectedLessonSummary ? `${lessonNumber(selectedLessonSummary)} · ${lessonName(selectedLessonSummary)}` : '',
          Boolean(loadingLessonId))}
        {field('group', `3 · ${groupSingular.toUpperCase()}`, `${navigationGroups.length} ${groupPlural}`,
          selectedGroup
            ? `${missionExperience ? `${selectedGroupPosition + 1} · ` : ''}${selectedGroup.label} · ${selectedGroup.cardIndexes.length} tarjetas`
            : '')}
      </View>

      <View style={styles.cardHeading}>
        <Text style={styles.sectionTitle}>4 · TARJETA</Text>
        <Text style={styles.cardCount}>
          {visibleCards.length} en {selectedGroup?.label || groupReference}
        </Text>
      </View>
      {isLoading ? <ActivityIndicator color="#6e4aad" size="large" style={styles.loading} /> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.pageFrame}>
        <FlatList
          ListEmptyComponent={
            !isLoading && selectedLesson && selectedGroupId
              ? <Text style={styles.empty}>No hay tarjetas en {groupReference}.</Text>
              : null
          }
          ListHeaderComponent={navigator}
          contentContainerStyle={styles.page}
          data={visibleCards}
          getItemLayout={(_, index) => ({
            index,
            length: CARD_ROW_HEIGHT + CARD_ROW_GAP,
            offset: (CARD_ROW_HEIGHT + CARD_ROW_GAP) * index,
          })}
          ItemSeparatorComponent={() => <View style={styles.cardGap} />}
          keyExtractor={({ card, index }) => `${index}-${card.slide_id || card.prompt}`}
          ref={cardListRef}
          renderItem={({ item }) => {
            const selected = item.index === lastOpenedCardIndex;
            const interaction = (item.card.interaction_type || 'choice').replaceAll('_', ' ');
            const cardGroupLabel = missionExperience && selectedGroupPosition >= 0
              ? `Capítulo ${selectedGroupPosition + 1}, ${selectedGroup?.label}`
              : selectedGroup?.label || groupSingular;
            return (
              <Pressable
                accessibilityLabel={`Abrir tarjeta ${item.index + 1}. ${item.card.prompt}. ${cardGroupLabel}, tarjeta ${item.groupPosition + 1} de ${visibleCards.length}.${missionExperience ? ` Modalidad interna ${item.card.stage}.` : ''}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => openCard(item.index)}
                style={[styles.cardButton, selected ? styles.cardButtonSelected : null]}
              >
                <View style={[styles.cardNumber, selected ? styles.cardNumberSelected : null]}>
                  <Text style={[styles.cardNumberText, selected ? styles.cardNumberTextSelected : null]}>
                    #{item.index + 1}
                  </Text>
                </View>
                <View style={styles.cardText}>
                  <Text numberOfLines={2} style={styles.cardPrompt}>{item.card.prompt}</Text>
                  <Text numberOfLines={1} style={styles.cardMeta}>
                    {selectedGroup?.label || item.card.stage} {item.groupPosition + 1}/{visibleCards.length}
                    {missionExperience ? ` · modalidad ${item.card.stage}` : ''} · {interaction} · {item.card.options.length} opción{item.card.options.length === 1 ? '' : 'es'}
                  </Text>
                </View>
                <Text style={styles.openArrow}>›</Text>
              </Pressable>
            );
          }}
          showsVerticalScrollIndicator={false}
        />
      </View>
      <Modal
        animationType="fade"
        onRequestClose={() => setOpenMenu(null)}
        transparent
        visible={Boolean(activeMenu)}
      >
        <Pressable
          accessibilityLabel="Cerrar lista"
          accessibilityRole="button"
          onPress={() => setOpenMenu(null)}
          style={styles.sheetBackdrop}
        />
        <View style={styles.sheet}>
          <Text accessibilityRole="header" style={styles.sheetTitle}>{activeMenu?.title}</Text>
          <ScrollView contentContainerStyle={styles.sheetList}>
            {(activeMenu?.options || []).map(option => (
              <Pressable
                accessibilityLabel={option.label}
                accessibilityRole="button"
                accessibilityState={{ selected: option.selected }}
                key={option.key}
                onPress={() => {
                  setOpenMenu(null);
                  option.onPress();
                }}
                style={[styles.sheetOption, option.selected ? styles.sheetOptionSelected : null]}
              >
                <Text numberOfLines={2} style={[styles.sheetOptionTitle, option.selected ? styles.sheetOptionTitleSelected : null]}>
                  {option.title}
                </Text>
                {option.detail ? <Text style={styles.sheetOptionDetail}>{option.detail}</Text> : null}
                {option.selected ? <Text style={styles.sheetCheck}>✓</Text> : null}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: '#f7f2fb', flex: 1 },
  pageFrame: { alignSelf: 'center', flex: 1, maxWidth: 760, width: '100%' },
  page: { padding: 14, paddingBottom: 40 },
  listHeader: { gap: 11, marginBottom: 9 },
  header: { alignItems: 'flex-start', flexDirection: 'row', gap: 12, justifyContent: 'space-between' },
  headerCopy: { flex: 1, minWidth: 0 },
  eyebrow: { color: '#76559e', fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  title: { color: '#2b2433', fontSize: 28, fontWeight: '900', marginTop: 1 },
  subtitle: { color: '#675f6f', fontSize: 12, lineHeight: 17, marginTop: 2 },
  exitButton: { backgroundColor: '#fff', borderColor: '#cdbbdd', borderRadius: 13, borderWidth: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 12 },
  exitText: { color: '#533278', fontSize: 12, fontWeight: '900' },
  toolsToggle: { alignItems: 'center', backgroundColor: '#eee3f7', borderRadius: 14, flexDirection: 'row', minHeight: 48, paddingHorizontal: 13, paddingVertical: 8 },
  toolsCopy: { flex: 1, minWidth: 0 },
  toolsTitle: { color: '#3f2859', fontSize: 12, fontWeight: '900' },
  toolsStatus: { color: '#675176', fontSize: 9, marginTop: 2 },
  toolsArrow: { color: '#67418c', fontSize: 22, fontWeight: '800', marginLeft: 10 },
  toolsPanel: { backgroundColor: '#f4edf9', borderRadius: 16, gap: 10, padding: 13 },
  instructionsTitle: { color: '#3f2859', fontSize: 13, fontWeight: '900' },
  instructionsText: { color: '#675176', fontSize: 11, lineHeight: 17 },
  reportingPanel: { alignItems: 'center', backgroundColor: '#fff', borderColor: '#ded3e7', borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 10, justifyContent: 'space-between', padding: 11 },
  reportingCopy: { flex: 1 },
  reportingTitle: { color: '#2b2433', fontSize: 12, fontWeight: '900' },
  reportingStatus: { color: '#675f6f', fontSize: 10, marginTop: 3 },
  reportingButton: { alignItems: 'center', backgroundColor: '#67418c', borderRadius: 11, justifyContent: 'center', minHeight: 44, paddingHorizontal: 12 },
  reportingButtonDisabled: { backgroundColor: '#b9afbf', opacity: 0.65 },
  reportingButtonText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  error: { backgroundColor: '#fbeceb', borderRadius: 12, color: '#a34842', padding: 12, textAlign: 'center' },
  navigatorPanel: { backgroundColor: '#fff', borderColor: '#ded3e7', borderRadius: 20, borderWidth: 1, gap: 9, padding: 12 },
  stepLabel: { color: '#76559e', fontSize: 9, fontWeight: '900', letterSpacing: 0.9 },
  navigatorCount: { color: '#827888', fontSize: 9, fontWeight: '800' },
  standaloneField: { backgroundColor: '#fff', borderRadius: 13 },
  field: { alignItems: 'center', backgroundColor: '#f8f5fa', borderColor: '#d8cbe3', borderRadius: 13, borderWidth: 1, flexDirection: 'row', gap: 10, minHeight: 56, paddingHorizontal: 12, paddingVertical: 8 },
  fieldCopy: { flex: 1, minWidth: 0 },
  fieldHeading: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  fieldValue: { color: '#302837', fontSize: 15, fontWeight: '900', marginTop: 3 },
  fieldArrow: { color: '#67418c', fontSize: 18, fontWeight: '900' },
  sheetBackdrop: { backgroundColor: 'rgba(43, 36, 51, 0.45)', flex: 1 },
  sheet: { alignSelf: 'center', backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '70%', maxWidth: 760, paddingBottom: 28, paddingHorizontal: 14, paddingTop: 16, width: '100%' },
  sheetTitle: { color: '#2b2433', fontSize: 17, fontWeight: '900', marginBottom: 10, paddingHorizontal: 4 },
  sheetList: { gap: 6, paddingBottom: 6 },
  sheetOption: { alignItems: 'center', backgroundColor: '#f8f5fa', borderColor: '#e6dcee', borderRadius: 13, borderWidth: 1, flexDirection: 'row', gap: 10, minHeight: 50, paddingHorizontal: 13, paddingVertical: 8 },
  sheetOptionSelected: { backgroundColor: '#f1e6f9', borderColor: '#9b71b8', borderWidth: 2 },
  sheetOptionTitle: { color: '#3b3342', flex: 1, fontSize: 14, fontWeight: '800' },
  sheetOptionTitleSelected: { color: '#4f2769', fontWeight: '900' },
  sheetOptionDetail: { color: '#827888', fontSize: 11, fontWeight: '800' },
  sheetCheck: { color: '#67418c', fontSize: 17, fontWeight: '900' },
  cardHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2, paddingTop: 1 },
  sectionTitle: { color: '#2b2433', fontSize: 14, fontWeight: '900' },
  cardCount: { color: '#766f7b', fontSize: 10, fontWeight: '700' },
  loading: { marginVertical: 18 },
  empty: { color: '#766f7b', padding: 24, textAlign: 'center' },
  cardGap: { height: CARD_ROW_GAP },
  cardButton: { alignItems: 'center', backgroundColor: '#fff', borderColor: '#ded3e7', borderRadius: 15, borderWidth: 1, flexDirection: 'row', height: CARD_ROW_HEIGHT, padding: 10 },
  cardButtonSelected: { backgroundColor: '#fbf7fe', borderColor: '#9b71b8', borderWidth: 2 },
  cardNumber: { alignItems: 'center', backgroundColor: '#eee3f7', borderRadius: 11, justifyContent: 'center', minHeight: 42, minWidth: 44, paddingHorizontal: 6 },
  cardNumberSelected: { backgroundColor: '#67418c' },
  cardNumberText: { color: '#67418c', fontSize: 12, fontWeight: '900' },
  cardNumberTextSelected: { color: '#fff' },
  cardText: { flex: 1, marginLeft: 10, minWidth: 0 },
  cardPrompt: { color: '#2f2934', fontSize: 13, fontWeight: '800', lineHeight: 16 },
  cardMeta: { color: '#7a717f', fontSize: 9, marginTop: 3, textTransform: 'capitalize' },
  openArrow: { color: '#76559e', fontSize: 24, fontWeight: '700', marginLeft: 7 },
});
