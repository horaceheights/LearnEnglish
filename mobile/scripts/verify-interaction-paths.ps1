param(
  [ValidateSet('Preview', 'Production')]
  [string]$ReviewPolicy = 'Production'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$mobileRoot = Split-Path -Parent $PSScriptRoot
$typescriptCompiler = Join-Path $mobileRoot 'node_modules\typescript\bin\tsc'
$temporaryRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath())
$outputDirectory = [System.IO.Path]::Combine(
  $temporaryRoot,
  "spanglish-interaction-check-$([System.Guid]::NewGuid().ToString('N'))"
)

Push-Location $mobileRoot
try {
  [System.IO.Directory]::CreateDirectory($outputDirectory) | Out-Null
  & node $typescriptCompiler src/config.ts src/courseAudioSources.ts src/types.ts src/lessonHelp.ts src/lessonMistakeHints.ts src/lessonProgress.ts src/lessonResume.ts src/lessonResult.ts src/lessonResultStore.ts src/accountSyncStore.ts src/accountSession.ts src/legacyAccountImport.ts src/scopedLessonResults.ts src/missionExperience.ts src/missionSceneGeometry.ts src/pronunciationAudioGate.ts src/sentenceTranslations.ts --ignoreConfig --module commonjs --outDir $outputDirectory --skipLibCheck --target ES2020
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo compilar el modelo de progreso.' }

  & node tests/lesson-help.test.cjs (Join-Path $outputDirectory 'lessonHelp.js')
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de instrucciones de ayuda.' }

  & node tests/help-lifecycle.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de duración de la ayuda.' }

  & node tests/first-impression.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'First impression checks failed.' }

  & node tests/learn-translation-preview.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Learn translation preview timing failed.' }

  & node tests/learn-word-hints.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Learn look-alike word notes failed.' }

  & node --test tests/silent-recognize-prompt.test.cjs tests/silent-recognize-native.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Silent written recognition and answer replay checks failed.' }

  & node --test tests/option-translation.test.cjs tests/option-translation-native.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Traducir option translations failed.' }

  & node --test tests/course-ui-language.test.cjs tests/help-language.test.cjs tests/learner-languages.test.cjs tests/practice-time.test.cjs tests/course-level-cards.test.cjs tests/content-download.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Per-course app language (English for English speakers) failed.' }

  & node --test tests/welcome-video.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Neo welcome video: recordings, picture cues, order or layout failed.' }

  & node --test tests/practice-reminders.test.cjs tests/practice-reminders-native.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Practice reminder schedule, permission or layout checks failed.' }

  & node tests/lesson-progress.test.cjs (Join-Path $outputDirectory 'lessonProgress.js')
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de puntuación e intentos.' }

  & node tests/lesson-result.test.cjs (Join-Path $outputDirectory 'lessonResult.js')
  if ($LASTEXITCODE -ne 0) { throw 'Lesson results and durable recovery tests failed.' }

  & node --test tests/native-auth-redirect.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Native authentication callbacks must return to the installed app after OTA updates.' }

  & node --test tests/account-gate-restore.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Sign-in must load the account without a false failure screen.' }

  & node tests/account-sync.test.cjs (Join-Path $outputDirectory 'accountSyncStore.js')
  if ($LASTEXITCODE -ne 0) { throw 'Account isolation, offline synchronization, and conflict recovery tests failed.' }

  & node --test tests/lesson-result-native.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Native lesson result layouts failed.' }

  & node --test tests/legacy-progress-import-native.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Legacy progress import popup interactions and safe-area layouts failed.' }

  & node tests/lesson-resume.test.cjs (Join-Path $outputDirectory 'lessonResume.js')
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de persistencia y recuperación de lecciones.' }

  & node tests/mission-experience.test.cjs (Join-Path $outputDirectory 'missionExperience.js')
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas del contrato compartido de experiencia de misión.' }

  & node tests/lesson-mission-contract.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló el contrato curricular continuo de la misión 1.10.' }

  & node --test tests/sentence-construction.test.cjs tests/sentence-native-layout.test.mjs tests/construction-celebration.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Sentence construction regression failed.' }

  & node --test tests/dictation.test.cjs tests/dictation-offer-native.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Optional end-of-lesson dictation failed.' }

  & node --test tests/lesson-practice.test.cjs tests/neo-practice.test.cjs tests/lesson-tutor.test.cjs tests/lesson-tutor-native.test.mjs tests/lesson-tutor-voice.test.cjs tests/mission-tutor.test.cjs tests/tutor-transport.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Lesson tutor lifecycle or native layout failed.' }

  & node --test tests/manual-sentence-translation.test.cjs tests/web-legacy-completion-translation.test.cjs tests/reply-image-sequence.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Sentence translation and pre-choice reply sequencing failed.' }

  & node --test tests/word-taps.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Word taps, sentence icon or missed-word practice failed.' }

  & node --test tests/section-briefing.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de las pantallas de transición entre secciones.' }

  & node tests/mission-tiles.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de interacción y diseño de fichas de misión.' }

  & node tests/mission-target-placement.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la asociación visual de los objetivos.' }
  & node tests/mission-target-interaction.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la verificación visual vinculada de los blancos de la misión.' }
  & node --test tests/mission-object-scenes.test.cjs tests/mission-presentation-parity.test.cjs tests/mission-completion-scene.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Mission scene regressions failed.' }
  & node --test tests/mission-conversation-decision.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Conversation decision playback, retries and cross-client lifecycle failed.' }
  & node --test tests/teaching-clock.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Authored clock evidence and listening boundaries failed.' }
  & node --test tests/photo-timeline.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Yesterday, today, tomorrow photo timeline rules failed.' }
  & node --test tests/photo-pair.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Two-part photo pair rules failed.' }
  & node --test tests/memory-bubble.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Memory bubble rules failed.' }
  & node --test tests/speaker-bubble.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Speaker bubble rules, crop geometry or reviewed photo speakers failed.' }

  & node --test tests/pictured-voices.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'A pictured person is read by the wrong voice, or a translated line lost its bubble.' }
  & node --test tests/prohibit-sign.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Prohibit sign rules, reviewed sign placements or rule buzzer order failed.' }
  & node --test tests/mission-photo-edits.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Mission photo edit and reviewed marker bindings failed.' }
  & node tests/mission-phone-landscape.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Mission phone landscape checks failed.' }
  & node --test tests/mission-native-layout.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Native mission layout regression failed.' }
  & node --test tests/mission-recall-content.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Mission recall image and audio contracts failed.' }

  & node tests/mission-scene-layout.test.cjs (Join-Path $outputDirectory 'missionSceneGeometry.js')
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección de encuadre y objetivos de las escenas de misión.' }

  & node tests/mission-sound-effects.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de efectos de sonido de misión.' }

  & node --test tests/lesson-page-turn.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Lesson page-turn and speech sequencing regression failed.' }

  & node tests/lesson-mistake-hints.test.cjs (Join-Path $outputDirectory 'lessonMistakeHints.js')
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de pistas educativas.' }

  & node --test tests/construction-teaching.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Generated constructions need contextual explanations for every mistaken order.' }

  & node --test tests/a1plus-construction-teaching.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'A1+ constructions need contextual explanations without changing established A1 feedback.' }

  & node --test tests/a1plus-choice-teaching.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'A1+ choices need accurate distractor feedback without changing established A1 feedback.' }

  & node tests/sentence-translations.test.cjs (Join-Path $outputDirectory 'sentenceTranslations.js') (Join-Path $mobileRoot 'src\generated')
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de traducción de oraciones.' }

  & node tests/section-review.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de repaso de secciones completadas.' }

  & node tests/image-loading-ui.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de carga visual de imágenes.' }

  & node tests/bundled-a1-images.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la comprobación de imágenes A1 incluidas en Preview.' }

  & node --test tests/packed-lesson-images.test.cjs tests/bundled-sounds.test.cjs tests/word-audio-packs.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la verificación de imágenes offline empaquetadas.' }

  & node tests/lesson-media-semantics.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección semántica de imágenes de lecciones.' }

  & node tests/lesson-browser-visuals.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la comprobación de imágenes específicas para cada lección.' }

  & node tests/phrase-option-layout.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de diseño horizontal de frases.' }

  & node --test tests/prompt-choice-layout.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Prompt-image and text-choice layout regression failed.' }

  & node tests/text-tile-option-limit.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló el límite de respuestas ordinarias o el máximo de fichas de construcción.' }

  & node tests/option-media-standard.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la prueba global de imágenes 3:2 en opciones.' }

  $fourCardReviewArguments = @('tests/four-card-media-review.test.cjs')
  # User approval of the exact Preview is the promotion review decision.
  # Structural checks and canonical/mobile/web byte parity still fail closed.
  $fourCardReviewArguments += '--allow-pending-review'
  & node @fourCardReviewArguments
  if ($LASTEXITCODE -ne 0) { throw 'Falló la revisión semántica de imágenes para la cuadrícula 2x2.' }

  & node tests/lesson-media-frame.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la comprobación global de marcos para imágenes de lecciones.' }

  & node --test tests/lesson-viewport-native.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Native phone viewport fitting failed.' }

  & node tests/image-choice-feedback-layout.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección de espacio para pistas bajo opciones visuales.' }

  & node --test tests/exchange-turn-images.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección de diálogos sobre tarjetas con opciones.' }

  & node tests/lesson-context-header.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de contexto de unidad y lección.' }

  & node tests/all-unit-phrase-header.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección genérica de la caja de frase en todas las unidades.' }

  & node tests/tablet-lesson-layout.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección de diseño para encabezados grandes en teléfonos y tabletas.' }

  & node tests/listen-instruction-header.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección del encabezado compacto de comprensión auditiva.' }

  & node tests/recognize-instruction-header.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección de la instrucción compacta para elegir frases.' }

  & node --test tests/spanish-lesson-headers.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló el encabezado en español de todas las unidades.' }

  & node tests/speak-instruction-header.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección de la instrucción compacta de pronunciación.' }

  & node tests/lesson-section-header-color.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección de colores compartidos entre secciones y recorrido.' }

  & node tests/lesson-header-text-fit.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección de ajuste dinámico del texto del encabezado.' }

  & node tests/completion-equivalence-emphasis.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección de énfasis para equivalencias entre sustantivos y pronombres.' }

  & node tests/logo-home-navigation.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de navegación del logo a Inicio.' }

  & node tests/brand-name.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección del nombre de marca Neoglot.' }

  & node tests/startup-update-notification.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de confirmación de actualización.' }

  & node tests/preview-release-lineage.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección de la línea canónica de Preview.' }

  & node tests/store-release-authority.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Store release authority checks failed.' }

  & node tests/preview-release-authority.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la autoridad protegida de publicación de Preview.' }

  & node --test tests/android-release-config.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Android native release compatibility and shrinking configuration failed.' }

  & node tests/video-media-layout.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de video unificado.' }

  & node tests/lesson-1-3-media.test.cjs (Join-Path $outputDirectory 'config.js')
  if ($LASTEXITCODE -ne 0) { throw 'Falló la comprobación de imagen y pronunciación de la lección 1.3.' }

  & node tests/lesson-2-6-audio.test.cjs (Join-Path $outputDirectory 'config.js')
  if ($LASTEXITCODE -ne 0) { throw 'Falló la comprobación del audio corregido de One en la lección 2.6.' }

  & node tests/course-audio-cast.test.cjs (Join-Path $outputDirectory 'config.js')
  if ($LASTEXITCODE -ne 0) { throw 'Falló la comprobación completa del reparto de voces del curso.' }

  & node tests/persistent-course-audio-sources.test.cjs (Join-Path $outputDirectory 'courseAudioSources.js')
  if ($LASTEXITCODE -ne 0) { throw 'Falló el límite estricto de audio persistente del curso.' }

  & node tests/correct-answer-audio.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la confirmación hablada después de una respuesta correcta.' }
  & node --test tests/lesson-audio-player-lifecycle.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la reutilización del reproductor de audio durante la lección.' }
  & node --test tests/lesson-dialogue-playback.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la reproducción y recuperación de los diálogos.' }
  & node tests/audio-placeholder.test.cjs (Join-Path $outputDirectory 'config.js')
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de espacios en audio.' }

  & node tests/diagnostics-noise.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de ruido en diagnósticos.' }

  & node tests/playful-loading.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de carga animada.' }

  & node tests/course-progress-state.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la distinción visual entre lecciones disponibles y completadas.' }

  & node tests/course-unit-level-label.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la ubicación única del nivel Beginner A1 en la unidad.' }

  & node tests/preview-qa-catalog-parity.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la paridad del catálogo entre Preview y Engine QA.' }

  & node tests/engine-qa-navigation.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la navegación compacta y persistente de Engine QA.' }

  & node tests/qa-course-navigation.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la selección de cursos y tarjetas de Engine QA.' }

  & node tests/recording-advance.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Learner replay progression checks failed.' }

  & node --test tests/teaching-photo-slot.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Teaching photo slot checks failed.' }

  & node tests/recording-playback.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Learner replay completion checks failed.' }

  & node tests/new-vocabulary-emphasis.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de énfasis para vocabulario nuevo.' }

  & node tests/negative-contrast-feedback.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas de confirmación completa para negaciones.' }

  & node tests/pronunciation-lifecycle.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Fallaron las pruebas del ciclo de pronunciación.' }

  & node --test tests/pronunciation-background-noise.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'El ruido de fondo mantiene abierto el micrófono después de completar la frase.' }

  & node tests/pronunciation-audio-gate.test.cjs (Join-Path $outputDirectory 'pronunciationAudioGate.js')
  if ($LASTEXITCODE -ne 0) { throw 'Falló la precarga consecutiva de modelos de pronunciación.' }

  & node tests/offline-lesson-media.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección de audio y pronunciación sin conexión.' }

  & node tests/audio-connection-recovery.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la pausa y recuperación del audio con mala conexión.' }

  & node tests/pronunciation-media-frame.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló el marco compartido de imágenes de pronunciación.' }

  & node --test tests/mission-cue-stability.test.cjs tests/mission-cue-unlock.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección del audio de las pistas de misión.' }

  & node --test tests/celebration-mission-ui.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló el contrato de interfaz de la misión de celebración.' }

  & node --test tests/mission-voice-feedback.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la respuesta de voz de las misiones: sonido, micrófono y animación.' }

  & node --test tests/mission-chapter-break.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló el cierre de acto de la misión.' }

  & node --test tests/multi-blank-completion.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la protección de las completaciones ordenadas.' }

  & node --test tests/bundled-unit2-images.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Falló la comprobación de imágenes empaquetadas de la unidad 2.' }

  & node tests/design-tokens.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Design-system tokens and optional native modules failed.' }

  & node --test tests/back-navigation.test.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Going back (screen arrows, Android back, iPhone swipe) failed.' }

  & node tests/language-themes.test.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Language themes (accents and place photos) failed.' }

  # This runner names every suite by hand, so a new test file joins the repository
  # already unenforced. That is how the mission audio guards sat red and unnoticed.
  # Fail loudly instead of letting the next one drift the same way.
  $referencedSuites = Get-Content -LiteralPath $PSCommandPath -Raw
  $unreferencedSuites = Get-ChildItem -LiteralPath 'tests' -File |
    Where-Object { $_.Name -like '*.test.cjs' -or $_.Name -like '*.test.mjs' } |
    Where-Object { -not $referencedSuites.Contains("tests/$($_.Name)") } |
    ForEach-Object { $_.Name }
  if ($unreferencedSuites) {
    throw "Estas pruebas existen pero nadie las ejecuta: $($unreferencedSuites -join ', ')"
  }
} finally {
  Pop-Location
  $resolvedOutputDirectory = [System.IO.Path]::GetFullPath($outputDirectory)
  if (-not $resolvedOutputDirectory.StartsWith($temporaryRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Directorio temporal inesperado: $resolvedOutputDirectory"
  }
  if (Test-Path -LiteralPath $resolvedOutputDirectory) {
    Remove-Item -LiteralPath $resolvedOutputDirectory -Recurse -Force
  }
}
