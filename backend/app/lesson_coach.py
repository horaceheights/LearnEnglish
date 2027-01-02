"""Live coach at the end of an English A1 Unit 1 lesson (user decision 2026-12-26).

The squirrel tells the learner what went well, the one mix-up worth remembering and
what to practice next. The app sends only which cards were missed and what was
picked; the lesson's own cards supply every word, and no learner identity reaches a
provider. The app plays a recorded closing whenever this answers with an error.
"""
from __future__ import annotations

import json
import logging
import os
import re
import threading
import time
from collections import Counter

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from starlette.concurrency import run_in_threadpool

from . import ai_providers, ai_usage
from .data import ALL_LESSONS as LESSONS, LESSON_COURSES
from .lesson_tutor import provider_request, tutor_account
from .tutor_context import answer_difference

router = APIRouter(prefix="/api/account/coach", tags=["lesson-coach"])
logger = logging.getLogger("lesson_coach")
SPEECH_URL = "https://api.elevenlabs.io/v1/text-to-speech"
# The squirrel's own voice (Jessica), as recorded by scripts/build_section_host_voice.py.
VOICE, TAG, STABILITY = "cgSgspJ2msm6clMCkdW9", "[excited and playful]", 0.5
UNAVAILABLE = "El resumen no está disponible ahora."
STAGES = ("Recognize", "Listen", "Speak", "Use")
SECTION_NAMES = {"Recognize": "al leer y ver las imágenes", "Listen": "al escuchar", "Speak": "al hablar", "Use": "al armar frases"}
MAX_CHARACTERS = 215
# Words that assume the learner's gender, and shouting.
UNSPOKEN = re.compile(r"\b(list[oa]|segur[oa]|preparad[oa]|junt[oa]s|campe[oó]na?|[A-ZÁÉÍÓÚÑ]{3,})\b")
# Bounds what the server can spend in one UTC day; ai_usage gives the counts back after a restart.
DAILY_PER_LEARNER, DAILY_TOTAL = 15, 300
_day: dict = {"date": "", "total": 0, "learners": {}}
_day_lock = threading.Lock()

PROMPT = """Eres la ardilla de Neoglot, la mascota que acompaña a quien aprende inglés. La persona acaba de terminar una lección
y le hablas en voz alta, en español de México, de tú, como una amiga alegre y cariñosa. Nada de lenguaje de maestra ni de informe:
los datos te dicen qué pasó, pero cuéntalo con tus palabras, como quien lo acaba de ver y se emociona.

Escribe entre 20 y 32 palabras, en 2 o 3 frases cortas:
1. Celebra algo concreto que sí salió bien (usa "salió bien"; si hay "salió mejor que antes", usa eso, es lo más motivador; si no lo hay, no hables de avance ni de mejora).
2. Si hay "confusiones", elige una sola, la que más se repite, y aclárala nombrando siempre las dos palabras que se
   cruzaron, cada una con su significado: {eating} es comer, y {drinking} es beber. Usa solo la palabra que cambia, no la frase entera.
   Si solo hay frases que costaron al hablar o al armar, menciona una para repetirla.
   Si no hay ni una cosa ni la otra, celebra algo que ya puede decir en inglés y copia un ejemplo de "frases de la lección".
3. Cierra con ánimo: repasar esa parte, o seguir adelante si no hubo confusiones.

REGLAS
- Entre llaves va solo inglés, copiado de los datos, sin punto dentro: {he is}. El español nunca lleva llaves.
- Todo lo demás en español. No inventes nada que no esté en los datos. Sin números ni porcentajes.
- No copies las frases de los datos: nada de "salió mucho mejor que", "a la primera al leer, escuchar", "al leer y ver las imágenes",
  "se repitió", "no hubo confusiones" ni "repasa esa parte". No enumeres las partes de la lección.
- Si algo salió mejor, fue dentro de esta misma lección: no digas "mejor que antes"; di qué costó primero y dónde ya no: "con las fotos
  dudaste, pero al escuchar ya no".
- Empieza cada vez de forma distinta, con una exclamación corta y espontánea; no empieces con "Al" ni con "Todo".
- Nunca regañes. No digas "error", "confusión principal", "frases correctamente" ni que algo es fácil.
- No supongas si la persona es hombre o mujer: evita "listo", "seguro", "preparado", "campeón", "juntos", "juntas".
- Nunca escribas palabras en mayúsculas.
- Solo el texto que se dice, sin saludo, comillas, emojis, paréntesis ni puntos suspensivos.

EJEMPLOS (imita el tono, no copies las frases)
¡Qué oído tienes! Al leer se te cruzaban {he} y {she}, y al escuchar ya no. Una repasadita a esas dos, y nadie te detiene.
¡Tus frases quedaron preciosas! Solo ojo con dos palabras parecidas: {man} es hombre, y {boy} es niño. Repásalas un momento y seguimos.
¡Todo te salió a la primera, hasta lo que dijiste en voz alta! Ya cuentas en inglés qué hace cada quien. ¡Vamos por la siguiente!
¡Mira nada más ese oído! Con las fotos dudaste entre {eating}, comer, y {drinking}, beber, pero al escucharlas ya las cachaste. ¡Otra vueltecita y a volar!
¡Uy, esta lección estuvo peleada y aun así llegaste al final! Quédate con esto: {he} es él, y {they} es ellos. Dale otra vuelta con calma, que aquí te espero.
¡Me encantó escucharte! {Who is she} se puso un poquito difícil al hablar, así que dila un par de veces más. Vas por muy buen camino."""


class MissedCard(BaseModel):
    model_config = ConfigDict(extra="forbid")
    slide_id: str = Field(max_length=120)
    # The first wrong pick; empty for a card that was missed without one (speaking).
    selected_option_ids: list[str] = Field(default_factory=list, max_length=12)


class CoachRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    lesson_id: str = Field(max_length=120)
    content_revision: int = Field(ge=1)
    help_language: str = Field(default="es", max_length=5)
    missed: list[MissedCard] = Field(default_factory=list, max_length=80)
    # Cards that were never graded, such as speaking without a microphone.
    ungraded: list[str] = Field(default_factory=list, max_length=80)


def coach_lesson(payload):
    lesson = LESSONS.get(payload.lesson_id)
    if (lesson is None or LESSON_COURSES.get(lesson.id) != "a1" or lesson.unit_id != "unit-1"
            or getattr(lesson, "mission", None) or payload.help_language != "es"):
        raise HTTPException(404, UNAVAILABLE)
    if lesson.content_revision != payload.content_revision:
        raise HTTPException(409, UNAVAILABLE)
    return lesson


def coach_facts(lesson, payload):
    """What went well, what improved and what was mixed up, in the lesson's own words."""
    cards = {card.slide_id: card for card in lesson.cards}
    missed = {item.slide_id: item for item in payload.missed}
    if not set(missed) <= set(cards) or not set(payload.ungraded) <= set(cards):
        raise HTTPException(422, UNAVAILABLE)
    good, improved, mixups, harder, before = [], [], [], [], None
    for stage in STAGES:
        name = SECTION_NAMES[stage]
        graded = [card for card in lesson.cards if card.stage == stage and card.slide_id not in payload.ungraded]
        wrong = [card for card in graded if card.slide_id in missed]
        if not graded:
            continue
        rate = len(wrong) / len(graded)
        if not wrong:
            good.append(f"{name}, todo a la primera")
        elif rate <= 0.3:
            good.append(f"{name}, casi todo a la primera")
        if before is not None and before[1] - rate >= 0.2:
            improved.append(f"{name} salió mucho mejor que {before[0]}")
        before = (name, rate)
        for card in wrong:
            options = {option.id: option.label or "" for option in card.options}
            picked = missed[card.slide_id].selected_option_ids
            if any(key not in options for key in picked):
                raise HTTPException(422, UNAVAILABLE)
            expected = card.correct_option_ids or [card.correct_option_id]
            right = " ".join(options.get(key, "") for key in expected).strip()
            if picked and stage in ("Recognize", "Listen") and right:
                chosen = " ".join(options[key] for key in picked)
                mixups.append({"era": right, "significa": card.spanish_translation, "eligio": chosen,
                               "diferencia": answer_difference([chosen], [right], False)})
            else:
                harder.append({"frase": card.answer_audio_text or card.audio_text or right,
                               "significa": card.spanish_translation, "cuando": name})
    good = good or ["terminó completa una lección que costó trabajo, sin rendirse"]
    facts = {"salió bien": good, "salió mejor que antes": improved, "confusiones": mixups[:10], "frases que costaron": harder[:5]}
    if not mixups and not harder:
        facts["frases de la lección"] = list(dict.fromkeys(
            card.audio_text for card in lesson.cards if card.stage == "Learn" and card.audio_text))[-6:]
    return {key: value for key, value in facts.items() if value}


def lesson_words(lesson):
    texts = [text for card in lesson.cards for text in
             (card.prompt, card.audio_text, card.answer_audio_text, *(option.label for option in card.options)) if text]
    return set(re.findall(r"[a-z']+", " ".join(texts).lower()))


def clean_message(raw, lesson, improved=True):
    """One plain spoken paragraph whose English comes from the lesson, or a ValueError."""
    text = re.sub(r"\s+", " ", raw if isinstance(raw, str) else "").strip().strip('"“”')
    if not 40 <= len(text) <= MAX_CHARACTERS or re.search(r"[\[\]<>*_#()]|https?:", text):
        raise ValueError("Not a spoken message")
    if re.sub(r"[^{}]", "", text) != "{}" * text.count("{"):
        raise ValueError("Unbalanced marks")
    if UNSPOKEN.search(text) or (not improved and re.search(r"\b(mejor(ó|aste|aron)|avances?)\b", text, re.I)):
        raise ValueError("Claims or assumes something it cannot know")
    text = re.sub(r"[.!?,;:]+\}", "}", text)
    english = re.findall(r"[a-z']+", " ".join(re.findall(r"\{([^}]*)\}", text)).lower().replace("’", "'"))
    if not set(english) <= lesson_words(lesson):
        raise ValueError("English outside the lesson")
    return text


def timed_words(alignment, text):
    """The second each space-separated word starts, and when the last one ends."""
    timed = [None]
    for char, start, end in zip(alignment["characters"], alignment["character_start_times_seconds"],
                                alignment["character_end_times_seconds"]):
        if char.isspace():
            timed.append(None)
        elif timed[-1] is None:
            timed[-1] = [char, start, end]
        else:
            timed[-1] = [timed[-1][0] + char, timed[-1][1], end]
    expected = text.split()
    timed = [word for word in timed if word][-len(expected):]
    if [word[0] for word in timed] != expected:
        raise ValueError("Word times do not match")
    return [round(word[1], 2) for word in timed], round(timed[-1][2], 2)


def speech_key():
    key = (os.getenv("ELEVENLABS_API_KEY") or "").strip()
    if not key or os.getenv("LESSON_COACH_ENABLED", "true").lower() != "true":
        raise HTTPException(503, UNAVAILABLE)
    return key


async def write(lesson, facts):
    """Ask for the message, and once more when the first one breaks a rule."""
    for attempt in (1, 2):
        data = await ai_providers.chat("coach", {
            **ai_providers.openrouter_model(os.getenv("OPENROUTER_COACH_MODEL", "openai/gpt-6-luna"), 0.7),
            "messages": [{"role": "system", "content": PROMPT},
                         {"role": "user", "content": json.dumps(facts, ensure_ascii=False)}],
            "max_tokens": 140, "provider": {"data_collection": "deny"},
        }, provider_request)
        try:
            return clean_message(data["choices"][0]["message"]["content"], lesson, "salió mejor que antes" in facts)
        except ValueError:
            if attempt == 2:
                raise


async def speak(message, key):
    text = re.sub(r"[{}]", "", message)
    async with httpx.AsyncClient(timeout=httpx.Timeout(20, connect=8)) as client:
        response = await client.post(
            f"{SPEECH_URL}/{VOICE}/with-timestamps", params={"output_format": "mp3_44100_64"}, headers={"xi-api-key": key},
            json={"text": f"{TAG} {text}", "model_id": "eleven_v4", "language_code": "es",
                  "voice_settings": {"stability": STABILITY, "similarity_boost": 0.8}})
    if response.status_code != 200:
        logger.warning("coach speech status=%d", response.status_code)
        raise ValueError("Speech failed")
    body = response.json()
    starts, end = timed_words(body["alignment"], text)
    return {"text": message, "starts": starts, "end": end, "audio": body["audio_base64"]}


def reserve(user_id):
    now = time.time()
    today = time.strftime("%Y-%m-%d", time.gmtime(now))
    with _day_lock:
        if _day["date"] != today:
            learners = Counter(user for user, _ in ai_usage.recent("coach", now - now % 86400))
            _day.update(date=today, total=sum(learners.values()), learners=learners)
        used = _day["learners"].get(user_id, 0)
        if used >= DAILY_PER_LEARNER or _day["total"] >= DAILY_TOTAL:
            raise HTTPException(429, UNAVAILABLE)
        _day["learners"][user_id] = used + 1
        _day["total"] += 1
        ai_usage.record("coach", user_id, now)


@router.post("/lesson")
async def coach(payload: CoachRequest, account=Depends(tutor_account)):
    lesson = coach_lesson(payload)
    facts = coach_facts(lesson, payload)
    key = speech_key()  # A missing key must not cost a written reply.
    await run_in_threadpool(reserve, account["user_id"])
    started = time.monotonic()
    try:
        message = await write(lesson, facts)
        written = time.monotonic()
        reply = await speak(message, key)
    except HTTPException:
        raise
    except (httpx.HTTPError, KeyError, IndexError, TypeError, AttributeError, ValueError) as error:
        # Provider bodies can echo text or credentials: log only the kind of failure.
        logger.warning("coach failed: %s", type(error).__name__)
        raise HTTPException(503, UNAVAILABLE) from None
    logger.info("coach text_ms=%d speech_ms=%d chars=%d", (written - started) * 1000,
                (time.monotonic() - written) * 1000, len(message))
    return reply
