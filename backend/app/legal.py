import html
import os


SUPPORT_EMAIL = os.getenv("SUPPORT_EMAIL", "gorreonazul@gmail.com").strip()


def _language(lang: str | None) -> str:
    return "en" if str(lang or "").strip().lower().startswith("en") else "es"


def _support_contact(lang: str = "es") -> str:
    if SUPPORT_EMAIL:
        safe_email = html.escape(SUPPORT_EMAIL)
        return f'<a href="mailto:{safe_email}">{safe_email}</a>'
    if lang == "en":
        return "the support email published on our Google Play listing"
    return "el correo de soporte publicado en nuestra ficha de Google Play"


def _page(title: str, body: str, lang: str = "es", path: str = "") -> str:
    if lang == "en":
        switch = f'<a href="{path}">Español</a>'
        updated = "Last updated: 31 December 2026"
    else:
        switch = f'<a href="{path}?lang=en">English</a>'
        updated = "Última actualización: 31 de diciembre de 2026"
    return f"""<!doctype html>
<html lang="{lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{html.escape(title)} | Neoglot</title>
  <style>
    :root {{ color-scheme: light; font-family: Arial, sans-serif; color: #24333a; background: #fbf7ef; }}
    body {{ margin: 0; }}
    main {{ box-sizing: border-box; margin: 0 auto; max-width: 820px; min-height: 100vh; padding: 42px 22px 64px; }}
    header {{ background: #163b5c; border-radius: 24px; color: white; padding: 28px; }}
    header p {{ color: #f6cb52; font-weight: 700; letter-spacing: .08em; margin: 0 0 8px; text-transform: uppercase; }}
    h1 {{ font-size: clamp(30px, 6vw, 46px); margin: 0; }}
    article {{ background: white; border: 1px solid #e7ded0; border-radius: 24px; margin-top: 20px; padding: 28px; }}
    h2 {{ color: #176f73; font-size: 21px; margin-top: 30px; }}
    h2:first-child {{ margin-top: 0; }}
    p, li {{ font-size: 16px; line-height: 1.65; }}
    a {{ color: #176f73; font-weight: 700; }}
    .note {{ background: #fff1d5; border-left: 5px solid #e5ad3d; border-radius: 8px; padding: 14px 16px; }}
    footer {{ color: #657178; font-size: 13px; padding: 22px 4px; text-align: center; }}
    nav {{ padding: 14px 6px 0; text-align: right; }}
  </style>
</head>
<body><main><header><p>Neoglot</p><h1>{html.escape(title)}</h1></header><nav>{switch}</nav><article>{body}</article>
<footer>{updated}</footer></main></body>
</html>"""


def _privacy_policy_en() -> str:
    return _page(
        "Privacy policy",
        f"""
<h2>Who we are</h2>
<p>Neoglot is an educational app for practising languages. This policy explains what information the app processes, what it is used for and what choices you have.</p>

<h2>Information we process</h2>
<ul>
  <li><strong>Profile:</strong> display name, internal identifier and profile preferences.</li>
  <li><strong>Account:</strong> email and sign-in identity managed by Clerk; Neoglot links that identity to your profile and progress.</li>
  <li><strong>Learning activity:</strong> lessons visited, answers, attempts, results, progress and activity dates.</li>
  <li><strong>Pronunciation:</strong> voice recordings you choose to send to receive an assessment.</li>
  <li><strong>Optional feedback:</strong> answers to lesson surveys and the text you confirm after dictating a comment.</li>
  <li><strong>Practice reminders, only if you turn them on:</strong> your phone's notification identifier, the days and time you choose, your time zone, the languages of the course and when you last opened the app.</li>
  <li><strong>Technical data:</strong> app version, device type, operating system, technical identifiers, crashes, performance and diagnostics.</li>
</ul>

<h2>How we use information</h2>
<p>We use it to save your progress, grade exercises, assess pronunciation, operate and protect the service, investigate errors and improve how the app works.</p>

<h2>Pronunciation and audio</h2>
<p>When you use pronunciation practice, the audio is sent encrypted to our services and to Microsoft Azure Speech to produce the result. Neoglot processes that audio to answer the request and does not intentionally keep it in its progress database.</p>

<h2>Surveys and spoken comments</h2>
<p>When you choose to answer a survey, we save the options you selected and the written comment you confirm. If you use the microphone, the audio is sent encrypted to Microsoft Azure Speech to produce a transcription and is not intentionally kept in our database.</p>

<h2>Providers</h2>
<p>The AI Tutor is optional. When you open it or send a question, we share the card's context and the necessary conversation with the AI service that prepares the explanation: OpenRouter and its model provider, or Microsoft Azure. When you use its microphone, we send the recording to be transcribed; you can edit the text before sending it as a question. If you ask to hear an explanation, we send that text to the voice provider, OpenRouter or Google. We do not send your name, email or account identifier to the tutor, and we do not save these conversations or recordings in the progress database. To apply usage limits, we keep the account identifier and the time of each AI request, without its content, and remove them after about a day. Conversations are kept temporarily on the device during the activity; providers may keep records under their own policies. Avoid including personal information in your questions.</p>
<p>We use providers that process information on Neoglot's behalf, including Clerk for accounts and sign-in, Render for infrastructure and database, Microsoft Azure Speech for pronunciation, OpenRouter, Microsoft Azure and Google Cloud for the optional AI features, ElevenLabs and Simli for the conversation with Neo, Sentry for diagnostics and performance, and Expo/EAS to build and distribute the app and its updates. Each provider may keep technical data under its own policies and security obligations.</p>

<h2>Practice reminders</h2>
<p>Reminders are optional. To deliver them, we send your phone's notification identifier and the reminder text to Expo, which passes them to Google (Android) or Apple (iPhone). The text names the language you study and may mention your daily goal; it does not include your name, email or progress. We remove this data when you turn reminders off, sign out or delete your profile, and after 60 days without opening the app. If your phone has no connection at that moment, we remove it when it reconnects.</p>

<h2>Optional review with Liam</h2>
<p>When you start the review, we share the lesson content and the necessary exchange with OpenRouter and its model provider, or with Microsoft Azure. The recordings you send to be transcribed and the replies that are turned into speech are processed through OpenRouter and its model providers, Microsoft Azure or Google. You can review the transcription before sending it. The feedback is based on the text; it does not grade your pronunciation or change your progress. Neoglot does not save these exchanges or recordings in its progress database; providers may keep records under their own policies. Avoid including personal data.</p>

<h2>Optional conversation with Neo</h2>
<p>Neo is an artificial intelligence with a generated face and voice; it is not a person. The call is optional and uses only the microphone; it does not use the camera. When you start it, your voice is sent encrypted to ElevenLabs, which transcribes it, generates Neo's replies with a Google language model and turns them into speech. Neo's voice, not yours, is sent to Simli to animate his face. We share your first name with ElevenLabs for the greeting; we do not send your email or other profile data.</p>
<p>Neoglot does not save the audio or the transcript of the call; the transcript is only shown on screen while the call lasts. We keep a minimal record of each call: the account identifier, the unit and the start and end times. ElevenLabs and Simli may keep records of the conversation under their own policies. Avoid including personal data.</p>

<h2>Optional dictation</h2>
<p>After finishing a lesson you can do a dictation on paper. The camera opens only when you ask for it. The photo of your handwriting is sent to OpenRouter and the model provider, or to Google Cloud, only to read the written text; Neoglot compares it with the correct sentence. We do not save the photo or the text that was read, and the dictation does not change your score or your progress. Providers may keep records under their own policies. Photograph only the paper, with no faces or personal data.</p>

<h2>Diagnostics and session replay</h2>
<p>Sentry may receive crashes, performance metrics and technical replays associated with an error. We configure replay to hide the interface's text, images and graphics. We do not use this data for advertising.</p>

<h2>Sale, advertising and security</h2>
<p>We do not sell personal information and we do not currently show ads. Information sent by the app travels over encrypted HTTPS connections.</p>

<h2>Retention and deletion</h2>
<p>We keep the profile and learning activity while the profile remains active. You can delete them from the app. Some technical records may be kept for limited periods for security, abuse prevention or provider obligations.</p>
<p>See the <a href="/delete-account?lang=en">instructions for deleting your profile and your data</a>.</p>

<h2>Age</h2>
<p>Neoglot is intended for adults aged 18 or older. We do not knowingly collect personal data from anyone under 18.</p>

<h2>Contact</h2>
<p>For privacy questions, write to {_support_contact("en")}.</p>
""",
        "en",
        "/privacy",
    )


def privacy_policy_html(lang: str | None = None) -> str:
    if _language(lang) == "en":
        return _privacy_policy_en()
    return _page(
        "Política de privacidad",
        f"""
<h2>Quiénes somos</h2>
<p>Neoglot es una aplicación educativa para practicar idiomas. Esta política explica qué información procesa la aplicación, para qué se utiliza y qué opciones tienes.</p>

<h2>Información que procesamos</h2>
<ul>
  <li><strong>Perfil:</strong> nombre visible, identificador interno y preferencias del perfil.</li>
  <li><strong>Cuenta:</strong> correo e identidad de acceso gestionados por Clerk; Neoglot vincula esa identidad con tu perfil y progreso.</li>
  <li><strong>Actividad de aprendizaje:</strong> lecciones visitadas, respuestas, intentos, resultados, progreso y fechas de actividad.</li>
  <li><strong>Pronunciación:</strong> grabaciones de voz que decides enviar para recibir una evaluación.</li>
  <li><strong>Comentarios opcionales:</strong> respuestas a encuestas de la lección y el texto que confirmas después de dictar un comentario.</li>
  <li><strong>Recordatorios de práctica, solo si los activas:</strong> el identificador de notificaciones de tu teléfono, los días y la hora que eliges, tu zona horaria, los idiomas del curso y cuándo abriste la aplicación por última vez.</li>
  <li><strong>Datos técnicos:</strong> versión de la aplicación, tipo de dispositivo, sistema operativo, identificadores técnicos, fallos, rendimiento y diagnóstico.</li>
</ul>

<h2>Cómo usamos la información</h2>
<p>La usamos para guardar tu progreso, calificar ejercicios, evaluar pronunciación, operar y proteger el servicio, investigar errores y mejorar el funcionamiento de la aplicación.</p>

<h2>Pronunciación y audio</h2>
<p>Cuando utilizas la práctica de pronunciación, el audio se transmite cifrado a nuestros servicios y a Microsoft Azure Speech para generar el resultado. Neoglot procesa ese audio para responder a la solicitud y no lo conserva intencionalmente en su base de datos de progreso.</p>

<h2>Encuestas y comentarios hablados</h2>
<p>Cuando decides responder una encuesta, guardamos las opciones seleccionadas y el comentario escrito que confirmas. Si utilizas el micrófono, el audio se envía cifrado a Microsoft Azure Speech para producir una transcripción y no se conserva intencionalmente en nuestra base de datos.</p>

<h2>Proveedores</h2>
<p>El Tutor IA es opcional. Al abrirlo o enviar una pregunta, compartimos el contexto de la tarjeta y la conversación necesaria con el servicio de IA que prepara la explicación: OpenRouter y su proveedor del modelo, o Microsoft Azure. Al usar su micrófono, enviamos la grabación para transcribirla; puedes editar el texto antes de enviarlo como pregunta. Si pides escuchar una explicación, enviamos ese texto al proveedor de voz, OpenRouter o Google. No enviamos tu nombre, correo o identificador de cuenta al tutor, ni guardamos estas conversaciones o grabaciones en la base de datos de progreso. Para aplicar los límites de uso, guardamos el identificador de la cuenta y la hora de cada solicitud de IA, sin su contenido, y los eliminamos después de aproximadamente un día. Las conversaciones se mantienen temporalmente en el dispositivo durante la actividad; los proveedores pueden conservar registros según sus políticas. Evita incluir información personal en tus preguntas.</p>
<p>Utilizamos proveedores que procesan información por cuenta de Neoglot, incluidos Clerk para cuentas y acceso, Render para infraestructura y base de datos, Microsoft Azure Speech para pronunciación, OpenRouter, Microsoft Azure y Google Cloud para las funciones opcionales de IA, ElevenLabs y Simli para la conversación con Neo, Sentry para diagnóstico y rendimiento, y Expo/EAS para crear y distribuir la aplicación y sus actualizaciones. Cada proveedor puede conservar datos técnicos conforme a sus propias políticas y obligaciones de seguridad.</p>

<h2>Recordatorios de práctica</h2>
<p>Los recordatorios son opcionales. Para entregarlos, enviamos el identificador de notificaciones de tu teléfono y el texto del recordatorio a Expo, que los pasa a Google (Android) o a Apple (iPhone). El texto nombra el idioma que estudias y puede mencionar tu meta diaria; no incluye tu nombre, correo ni progreso. Eliminamos estos datos cuando desactivas los recordatorios, cierras sesión o eliminas tu perfil, y después de 60 días sin abrir la aplicación. Si tu teléfono no tiene conexión en ese momento, los eliminamos cuando se vuelva a conectar.</p>

<h2>Repaso opcional con Liam</h2>
<p>Al iniciar el repaso, compartimos el contenido de la lección y el intercambio necesario con OpenRouter y su proveedor del modelo, o con Microsoft Azure. Las grabaciones que envías para transcribir y las respuestas que se convierten en voz se procesan a través de OpenRouter y sus proveedores de modelos, Microsoft Azure o Google. Puedes revisar la transcripción antes de enviarla. El feedback se basa en el texto, no califica tu pronunciación ni cambia tu progreso. Neoglot no guarda estos intercambios ni grabaciones en su base de datos de progreso; los proveedores pueden conservar registros conforme a sus políticas. Evita incluir datos personales.</p>

<h2>Conversación opcional con Neo</h2>
<p>Neo es una inteligencia artificial con rostro y voz generados; no es una persona. La llamada es opcional y solo usa el micrófono; no usa la cámara. Al iniciarla, tu voz se envía cifrada a ElevenLabs, que la transcribe, genera las respuestas de Neo con un modelo de lenguaje de Google y las convierte en voz. La voz de Neo, no la tuya, se envía a Simli para animar su rostro. Compartimos tu nombre de pila con ElevenLabs para el saludo; no enviamos tu correo ni otros datos del perfil.</p>
<p>Neoglot no guarda el audio ni la transcripción de la llamada; la transcripción solo se muestra en pantalla mientras dura. Guardamos un registro mínimo de cada llamada: el identificador de la cuenta, la unidad y las horas de inicio y fin. ElevenLabs y Simli pueden conservar registros de la conversación conforme a sus políticas. Evita incluir datos personales.</p>

<h2>Dictado opcional</h2>
<p>Al terminar una lección puedes hacer un dictado en papel. La cámara solo se abre cuando tú lo pides. La foto de tu escritura se envía a OpenRouter y al proveedor del modelo, o a Google Cloud, únicamente para leer el texto escrito; la comparación con la frase correcta la hace Neoglot. No guardamos la foto ni el texto leído, y el dictado no cambia tu puntuación ni tu progreso. Los proveedores pueden conservar registros conforme a sus políticas. Fotografía solo el papel, sin rostros ni datos personales.</p>

<h2>Diagnóstico y reproducción de sesiones</h2>
<p>Sentry puede recibir fallos, métricas de rendimiento y reproducciones técnicas asociadas a un error. Configuramos la reproducción para ocultar texto, imágenes y gráficos de la interfaz. No usamos estos datos con fines publicitarios.</p>

<h2>Venta, publicidad y seguridad</h2>
<p>No vendemos información personal ni mostramos anuncios actualmente. La información transmitida por la aplicación viaja mediante conexiones HTTPS cifradas.</p>

<h2>Conservación y eliminación</h2>
<p>Conservamos el perfil y la actividad de aprendizaje mientras el perfil permanezca activo. Puedes eliminarlos desde la aplicación. Algunos registros técnicos pueden conservarse durante periodos limitados por seguridad, prevención de abuso u obligaciones del proveedor.</p>
<p>Consulta las <a href="/delete-account">instrucciones para eliminar tu perfil y tus datos</a>.</p>

<h2>Edad</h2>
<p>Neoglot está dirigido a personas adultas de 18 años o más. No recopilamos intencionalmente datos personales de menores de 18 años.</p>

<h2>Contacto</h2>
<p>Para preguntas sobre privacidad, escribe a {_support_contact()}.</p>
""",
        "es",
        "/privacy",
    )


def _account_deletion_en() -> str:
    return _page(
        "Delete your profile and your data",
        f"""
<h2>Deleting from Neoglot</h2>
<p>You can request deletion directly from the app:</p>
<ol>
  <li>Open Neoglot and go to your profile.</li>
  <li>On the main screen, tap the round profile button next to the greeting.</li>
  <li>Tap <strong>Eliminar mi perfil y mis datos</strong> (Delete my profile and my data).</li>
  <li>Confirm <strong>Eliminar definitivamente</strong> (Delete permanently).</li>
</ol>
<p class="note"><strong>This action is permanent.</strong> Once confirmed, the learner profile is deleted and the local session on the device is closed.</p>
<p>On the web version, use <strong>Eliminar mi cuenta</strong> (Delete my account). For accounts linked to Clerk, the sign-in account is deleted too.</p>

<h2>What information is deleted</h2>
<ul>
  <li>The display name, internal identifier and profile preferences.</li>
  <li>The progress, visits and results of the lessons.</li>
  <li>The attempts and answers recorded for that profile.</li>
  <li>The survey answers and comments associated with the profile.</li>
  <li>The practice reminder settings and notification identifiers.</li>
</ul>

<h2>Information that is not part of the profile</h2>
<p>We keep a minimal reference to the deleted account in order to reject previously issued sessions and to stop deleted progress from reappearing through a late synchronisation. The record of calls with Neo (unit and times, with no audio or transcript) is kept with that reference.</p>
<p>Neoglot does not intentionally keep pronunciation recordings in its progress database. Diagnostic and infrastructure providers may keep limited technical records for the period set by their policies or by security obligations.</p>

<h2>If you cannot open the app</h2>
<p>Request deletion through {_support_contact("en")}. Give the exact name of your Neoglot profile so we can find it. We may ask for additional information only to confirm that the request matches the right profile.</p>

<p><a href="/privacy?lang=en">Read the privacy policy</a></p>
""",
        "en",
        "/delete-account",
    )


def account_deletion_html(lang: str | None = None) -> str:
    if _language(lang) == "en":
        return _account_deletion_en()
    return _page(
        "Eliminar tu perfil y tus datos",
        f"""
<h2>Eliminación desde Neoglot</h2>
<p>Puedes solicitar la eliminación directamente desde la aplicación:</p>
<ol>
  <li>Abre Neoglot y entra a tu perfil.</li>
  <li>En la pantalla principal, toca el botón circular de perfil que aparece junto al saludo.</li>
  <li>Toca <strong>Eliminar mi perfil y mis datos</strong>.</li>
  <li>Confirma <strong>Eliminar definitivamente</strong>.</li>
</ol>
<p class="note"><strong>Esta acción es permanente.</strong> Una vez confirmada, se elimina el perfil del alumno y se cierra la sesión local en el dispositivo.</p>
<p>En la versión web, utiliza <strong>Eliminar mi cuenta</strong>. Para las cuentas vinculadas a Clerk, también se elimina la cuenta de acceso.</p>

<h2>Qué información se elimina</h2>
<ul>
  <li>El nombre visible, identificador interno y preferencias del perfil.</li>
  <li>El progreso, las visitas y resultados de las lecciones.</li>
  <li>Los intentos y respuestas registrados para ese perfil.</li>
  <li>Las respuestas y comentarios de encuestas asociados al perfil.</li>
  <li>La configuración de los recordatorios de práctica y los identificadores de notificaciones.</li>
</ul>

<h2>Información que no forma parte del perfil</h2>
<p>Conservamos una referencia mínima de la cuenta eliminada para rechazar sesiones previamente emitidas y evitar que el progreso borrado reaparezca por una sincronización atrasada. El registro de llamadas con Neo (unidad y horas, sin audio ni transcripción) se conserva junto a esa referencia.</p>
<p>Neoglot no conserva intencionalmente las grabaciones de pronunciación en su base de datos de progreso. Los proveedores de diagnóstico e infraestructura pueden conservar registros técnicos limitados durante el periodo establecido por sus políticas o por obligaciones de seguridad.</p>

<h2>Si no puedes abrir la aplicación</h2>
<p>Solicita la eliminación mediante {_support_contact()}. Indica el nombre exacto de tu perfil de Neoglot para que podamos localizarlo. Podemos pedir información adicional únicamente para confirmar que la solicitud corresponde al perfil correcto.</p>

<p><a href="/privacy">Leer la política de privacidad</a></p>
""",
        "es",
        "/delete-account",
    )
