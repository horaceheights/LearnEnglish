"""Which course a hybrid Neo call practises: the language taught, the help language, the voice, the unit.

The English call was tuned first; the other courses reuse its rules through a transfer note, with their own
unit content, photos, voice, opening line and classroom phrases. Local evaluation only.
"""
from __future__ import annotations

import functools
import json
import os
import random

import neo_common as neo

GENERATED = neo.REPO_ROOT / "mobile" / "src" / "generated"

# target / help: (name for the prompt, ElevenLabs language code, Azure locale)
COURSES = {
    "en": {
        "name": "English (help in Spanish)", "catalog": "a1-course.json", "unit": "unit-1",
        "target": ("English", "en", "en-US"), "help": ("Spanish", "es", "es-MX"),
        "azure_voice": "en-US-AndrewMultilingualNeural", "goodbye": "Goodbye!", "cue": "Next photo.",
        "opening": ("<es>¡Hola! Soy Neo, tu compañero de práctica con inteligencia artificial. Hoy repasamos la Unidad 1: "
                    "personas, familia y acciones. Te muestro unas fotos y te pregunto en inglés. Si en cualquier momento "
                    "tienes una pregunta, pregúntame en español con confianza: estoy aquí para ayudarte. "
                    "No hay prisa, tómate tu tiempo para pensar tu respuesta.</es> Are you ready? <es>¿Listo?</es>"),
        "glossary": {
            "Look at this one": "Mira esta.", "Look at this photo": "Mira esta foto.", "Look at the photo": "Mira la foto.",
            "A new photo": "Una foto nueva.", "Another one": "Otra más.", "Next photo": "La siguiente foto.",
            "Now you": "Ahora tú.", "Say it with me": "Dilo conmigo.", "One more time": "Una vez más.",
            "Try again": "Intenta otra vez.", "We say": "Se dice:",
        },
    },
    "es": {
        "name": "Spanish (help in English)", "catalog": "es-a1-course.json", "unit": "es-a1-unit-1",
        "target": ("Spanish", "es", "es-MX"), "help": ("English", "en", "en-US"),
        "says": "Se dice:", "azure_voice": "es-MX-JorgeMultilingualNeural", "goodbye": "¡Adiós!", "cue": "Siguiente foto.",
        "opening": ("<es>Hi! I'm Neo, your AI practice partner. Today we review Unit 1: people, family and actions. "
                    "I'll show you some photos and ask you in Spanish. If you have a question at any time, don't hesitate to ask me in English: I'm here to help. There's no rush, take your time to think about your answer.</es> "
                    "¿Listo? <es>Are you ready?</es>"),
        "glossary": {
            "Mira esta foto": "Look at this photo.", "Mira esta": "Look at this one.", "Una foto nueva": "A new photo.",
            "Otra más": "Another one.", "Ahora tú": "Now you.", "Dilo conmigo": "Say it with me.",
            "Una vez más": "One more time.", "Intenta otra vez": "Try again.", "Se dice": "We say:",
        },
    },
    "de": {
        "name": "German (help in Spanish)", "catalog": "de-a1-course.json", "unit": "de-a1-unit-1",
        "target": ("German", "de", "de-DE"), "help": ("Spanish", "es", "es-MX"),
        "says": "Man sagt:", "azure_voice": "de-DE-FlorianMultilingualNeural", "goodbye": "Tschüss!", "cue": "Nächstes Foto.",
        "opening": ("<es>¡Hola! Soy Neo, tu compañero de práctica con inteligencia artificial. Hoy repasamos la Unidad 1: "
                    "personas y acciones. Te muestro unas fotos y te pregunto en alemán. Si en cualquier momento "
                    "tienes una pregunta, pregúntame en español con confianza: estoy aquí para ayudarte. "
                    "No hay prisa, tómate tu tiempo para pensar tu respuesta.</es> Bist du bereit? <es>¿Listo?</es>"),
        "glossary": {
            "Schau dir dieses Foto an": "Mira esta foto.", "Schau mal": "Mira.", "Ein neues Foto": "Una foto nueva.",
            "Noch eins": "Otra más.", "Jetzt du": "Ahora tú.", "Sag es mit mir": "Dilo conmigo.",
            "Noch einmal": "Una vez más.", "Versuch es noch einmal": "Intenta otra vez.", "Man sagt": "Se dice:",
        },
    },
    "fr": {
        "name": "French (help in Spanish)", "catalog": "fr-a1-course.json", "unit": "fr-a1-unit-1",
        "target": ("French", "fr", "fr-FR"), "help": ("Spanish", "es", "es-MX"),
        "says": "On dit :", "azure_voice": "fr-FR-RemyMultilingualNeural", "goodbye": "Au revoir !", "cue": "Photo suivante.",
        "opening": ("<es>¡Hola! Soy Neo, tu compañero de práctica con inteligencia artificial. Hoy repasamos la Unidad 1: "
                    "personas, familia y acciones. Te muestro unas fotos y te pregunto en francés. Si en cualquier momento "
                    "tienes una pregunta, pregúntame en español con confianza: estoy aquí para ayudarte. "
                    "No hay prisa, tómate tu tiempo para pensar tu respuesta.</es> Tu es prêt ? <es>¿Listo?</es>"),
        "glossary": {
            "Regarde cette photo": "Mira esta foto.", "Regarde celle-ci": "Mira esta.", "Une nouvelle photo": "Una foto nueva.",
            "Encore une fois": "Una vez más.", "Encore une": "Otra más.", "À toi": "Ahora tú.",
            "Dis-le avec moi": "Dilo conmigo.", "Essaie encore": "Intenta otra vez.", "On dit": "Se dice:",
        },
    },
    "pt": {
        "name": "Portuguese (help in Spanish)", "catalog": "pt-a1-course.json", "unit": "pt-a1-unit-1",
        "target": ("Brazilian Portuguese", "pt", "pt-BR"), "help": ("Spanish", "es", "es-MX"),
        "says": "Se diz:", "azure_voice": "pt-BR-MacerioMultilingualNeural", "goodbye": "Tchau!", "cue": "Próxima foto.",
        "opening": ("<es>¡Hola! Soy Neo, tu compañero de práctica con inteligencia artificial. Hoy repasamos la Unidad 1: "
                    "personas, familia y acciones. Te muestro unas fotos y te pregunto en portugués. Si en cualquier momento "
                    "tienes una pregunta, pregúntame en español con confianza: estoy aquí para ayudarte. "
                    "No hay prisa, tómate tu tiempo para pensar tu respuesta.</es> Você está pronto? <es>¿Listo?</es>"),
        "glossary": {
            "Olhe esta foto": "Mira esta foto.", "Olhe esta": "Mira esta.", "Uma foto nova": "Una foto nueva.",
            "Mais uma vez": "Una vez más.", "Mais uma": "Otra más.", "Agora você": "Ahora tú.",
            "Diga comigo": "Dilo conmigo.", "Tente de novo": "Intenta otra vez.", "Se diz": "Se dice:",
        },
    },
    "it": {
        "name": "Italian (help in Spanish)", "catalog": "it-a1-course.json", "unit": "it-a1-unit-1",
        "target": ("Italian", "it", "it-IT"), "help": ("Spanish", "es", "es-MX"),
        "says": "Si dice:", "azure_voice": "it-IT-GiuseppeMultilingualNeural", "goodbye": "Ciao!", "cue": "Prossima foto.",
        "opening": ("<es>¡Hola! Soy Neo, tu compañero de práctica con inteligencia artificial. Hoy repasamos la Unidad 1: "
                    "personas, familia y acciones. Te muestro unas fotos y te pregunto en italiano. Si en cualquier momento "
                    "tienes una pregunta, pregúntame en español con confianza: estoy aquí para ayudarte. "
                    "No hay prisa, tómate tu tiempo para pensar tu respuesta.</es> Sei pronto? <es>¿Listo?</es>"),
        "glossary": {
            "Guarda questa foto": "Mira esta foto.", "Guarda questa": "Mira esta.", "Una foto nuova": "Una foto nueva.",
            "Ancora una volta": "Una vez más.", "Un'altra": "Otra más.", "Tocca a te": "Ahora tú.",
            "Dillo con me": "Dilo conmigo.", "Riprova": "Intenta otra vez.", "Si dice": "Se dice:",
        },
    },
}


# The help language is its own choice. A course with another help language than its first one is one more entry,
# "fr+en": the same unit and photos, with the opening, the classroom translations and the rules in that language.
HELP_NAMES = {"es": "Spanish", "en": "English"}
ENGLISH_HELP = {
    "Mira esta foto.": "Look at this photo.", "Mira esta.": "Look at this one.", "Mira.": "Look.",
    "Una foto nueva.": "A new photo.", "Otra más.": "Another one.", "Ahora tú.": "Now you.", "Dilo conmigo.": "Say it with me.",
    "Una vez más.": "One more time.", "Intenta otra vez.": "Try again.", "Se dice:": "We say:",
}
SPANISH_NAMES = {"alemán": "German", "francés": "French", "portugués": "Portuguese", "italiano": "Italian"}


def _english_help(key: str) -> dict:
    """The course `key` (help in Spanish) with English as the help language."""
    import re
    base = dict(COURSES[key])
    ready = re.search(r"</es>\s*(.+?)\s*<es>", base["opening"]).group(1)
    language = next(english for spanish, english in SPANISH_NAMES.items() if spanish in base["opening"])
    people = "people and actions" if "personas y acciones" in base["opening"] else "people, family and actions"
    base["help"] = ("English", "en", "en-US")
    base["opening"] = (f"<es>Hi! I'm Neo, your AI practice partner. Today we review Unit 1: {people}. I'll show you some photos "
                       f"and ask you in {language}. If you have a question at any time, don't hesitate to ask me in English: I'm here to help. There's no rush, take your time to think about your answer.</es> {ready} <es>Are you ready?</es>")
    base["glossary"] = {phrase: ENGLISH_HELP[spanish] for phrase, spanish in base["glossary"].items()}
    return base


for _key in ("de", "fr", "pt", "it"):
    COURSES[f"{_key}+en"] = _english_help(_key)
for _key, _course in COURSES.items():
    _course["name"] = _course["name"].split(" (")[0]


def listing() -> list[dict]:
    """The courses to choose from, each with the help languages it can be taken in (its first one first)."""
    out = []
    for key, course in COURSES.items():
        if "+" in key:
            continue
        helps = [course["help"][1]] + [other.split("+")[1] for other in COURSES if other.startswith(key + "+")]
        out.append({"id": key, "name": course["name"], "help": [{"id": code, "name": HELP_NAMES[code]} for code in helps]})
    return out


@functools.lru_cache(maxsize=None)
def _catalog(name: str) -> list[dict]:
    return json.loads((GENERATED / name).read_text(encoding="utf-8"))


def lessons(course: str) -> list[dict]:
    config = COURSES[course]
    catalog = _catalog(config["catalog"])
    return [item for item in catalog if item.get("unit_id") == config["unit"]]


def learn_cards(lesson: dict):
    """(photo address, sentence) for every single-photo Learn card of a lesson."""
    for card in lesson.get("cards", []):
        options, text = card.get("options") or [], card.get("audio_text") or ""
        if card.get("stage") == "Learn" and len(options) == 1 and options[0].get("image_url") and text:
            yield options[0]["image_url"].split("?")[0], text


def variables(course: str, limit: int = 7000) -> dict:
    """What the unit taught. English keeps the summary the pilot uses; the others are read from their catalog."""
    if course == "en":
        return neo.unit_variables()
    unit, parts = lessons(course), []
    for lesson in unit:
        sentences = []
        for _, text in learn_cards(lesson):
            if text not in sentences:
                sentences.append(text)
        if sentences:
            parts.append(f"Lesson: {lesson.get('sub_lesson_title') or lesson.get('lesson_title') or lesson['id']}\n"
                         f"  Sentences: {' | '.join(sentences[:24])}")
    content = "\n".join(parts)
    if len(content) > limit:
        content = content[:limit].rsplit("\n", 1)[0]
    title = COURSES[course]["target"][0] + " Unit 1"
    return {"unit_title": title, "unit_content": content}


def action_photos() -> set[str]:
    """Photos that show an action. Every course uses the same photos, and English marks actions with -ing."""
    found = set()
    for lesson in lessons("en"):
        for url, text in learn_cards(lesson):
            if "ing" in text:
                found.add(url)
    return found


def photo_deck(course: str, count: int = neo.PHOTO_COUNT) -> list[dict]:
    """A few of the unit's Learn photos with everything the unit taught on each, like neo.photo_deck."""
    if course == "en":
        return neo.photo_deck()
    unit, taught, actions, choices = lessons(course), {}, action_photos(), []
    for lesson in unit:
        for url, text in learn_cards(lesson):
            if "?" not in text and text not in taught.setdefault(url, []):
                taught[url].append(text)
    for lesson in unit:
        photos: dict[str, list[str]] = {}
        for url, text in learn_cards(lesson):
            photos.setdefault(url, []).append(text)
        usable = [{"url": url, "shows": " / ".join(taught.get(url, texts))} for url, texts in photos.items()
                  if any(len(text.split()) >= 3 for text in texts) and not any("?" in text for text in texts)
                  and (neo.PHOTO_IMAGE_DIR / url.split("/")[-1]).is_file()]
        seen = {photo["url"] for photo in choices} | {photo["shows"] for photo in choices}
        usable = [photo for photo in usable if photo["url"] not in seen and photo["shows"] not in seen]
        usable = [photo for photo in usable if photo["url"] in actions] or usable
        if usable and "review" not in lesson["id"]:
            choices.append(random.choice(usable))
    if len(choices) > count:
        keep = sorted(random.sample(range(len(choices)), count))
        choices = [choices[index] for index in keep]
    return choices


HYBRID_MARKS = ("{{unit_content}}", "[NEXT]", "[END]", "HEARD:", "SAY:", "<es>")


def rewritten(template: str, course: str, needed: tuple = HYBRID_MARKS) -> str:
    """The English-course rules rewritten once for another course, examples and all, and kept in the local cache.

    A note saying "read English as German" was not enough: for the Spanish course, where the two languages
    swap places, the model went on teaching English. A fully rewritten text leaves nothing to carry over.
    """
    import hashlib
    import os

    import httpx
    if course == "en":
        return template
    config = COURSES[course]
    target, helper = config["target"][0], config["help"][0]
    unit = variables(course)["unit_content"]
    cache = neo.CACHE_DIR / f"rules-{course}-{hashlib.sha256((template + unit).encode()).hexdigest()[:12]}.txt"
    if cache.is_file():
        return cache.read_text(encoding="utf-8")
    task = "\n".join([
        "Below are the instructions for a voice tutor. They were written for learners of ENGLISH who speak SPANISH. "
        f"Rewrite them completely for learners of {target.upper()} who speak {helper.upper()}.",
        "- Keep every rule, its meaning, the order, the line structure and the dashes. Keep the instruction text itself in English.",
        f"- Wherever the text names the taught language (English), name {target}. Wherever it names the help language (Spanish), name {helper}.",
        f"- Rewrite EVERY quoted example. What the tutor or learner says in the taught language becomes natural beginner {target}, built only "
        "from the unit list below (its own way of saying who someone is, of asking who someone is and what they are doing, its own words for "
        f"people and actions). What is said in the help language becomes natural {helper}. Praise words become {target} praise words.",
        f"- The marks <es> and </es> stay exactly as they are; they now wrap every stretch of {helper}. Keep [NEXT], [END], HEARD:, SAY:, "
        "{{unit_title}}, {{unit_content}}, {goodbye}, {cue} and the function name next_photo exactly as written. Do not translate the line that starts with "
        "'Use ONLY these classroom phrases'.",
        f"- A slip is named in the HELP language with the two words inside it in {target}: the correction sentences \"Dijiste He en vez de They\", \"Dijiste study; es studying\" and \"Te faltó are\" become their natural form in {helper} (in English: \"You said X instead of Y\", \"You said X; it is Y\", \"You left out X\"). Their examples of slips become the slips a beginner really makes in {target}: the wrong gender or form of a small word (un for une, der for die), a wrong verb form, a missing small word.",
        "- Output only the rewritten instructions.",
        "",
        f"UNIT LIST ({target}):",
        unit,
        "",
        "INSTRUCTIONS TO REWRITE:",
        template,
    ])
    answer = httpx.post("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent",
                        headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"]}, timeout=300,
                        json={"contents": [{"role": "user", "parts": [{"text": task}]}], "generationConfig": {"temperature": 0.2}})
    if answer.status_code != 200:
        # The rewriting model cannot be reached (no credit): rather than no call at all, use the newest earlier
        # rewrite of the same kind of rules. It lacks the latest rule changes; the one that matters most is added.
        earlier = sorted(neo.CACHE_DIR.glob(f"rules-{course}-*.txt"), key=lambda path: path.stat().st_mtime, reverse=True)
        for path in earlier:
            text = path.read_text(encoding="utf-8")
            if all(mark in text for mark in needed) and ("HEARD:" in text) == ("HEARD:" in template):
                print(f"The {target} rules could not be rewritten ({answer.status_code}); using the earlier ones from {path.name}.", flush=True)
                return text + (chr(10) + "- WHEN THE CALL ENDS. Do not count the learner's replies. The call ends only after the learner has "
                               "answered about the photo with the highest number; until then, go on.")
        raise RuntimeError(f"Could not prepare the {target} rules: {answer.status_code} {answer.text[:200]}")
    text = "".join(part.get("text", "") for part in answer.json()["candidates"][0]["content"]["parts"]).strip()
    for mark in needed:
        if mark not in text:
            raise RuntimeError(f"The rewritten {target} rules lost {mark}.")
    neo.CACHE_DIR.mkdir(exist_ok=True)
    cache.write_text(text, encoding="utf-8")
    return text


def spoken(text: str) -> str:
    """Neo's words without the language marks."""
    import re
    return re.sub(r"\s+", " ", re.sub(r"</?es>|\[END\]", " ", text)).strip()


def agent_name(course: str) -> str:
    return neo.agent_name("simli") if course == "en" else f"{neo.agent_name('simli')} [{course}]"


# Added after the rewrite, in every course, so it needs no new rewrite. Approved 2026-12-06 after a French call
# in which "Ils sont les parents" and "Elle est la mère" were corrected to "ce sont" / "c'est" five times.
ACCEPT_RULE = (
    "- ACCEPT WHAT A NATIVE SPEAKER WOULD UNDERSTAND AS RIGHT. This rule comes before the slips rule. An answer that is true "
    "for the photo and that people really say in {target} is a RIGHT answer, even when the lesson says it another way: "
    "praise it and repeat it as the learner said it. You may then say the lesson's way once, as one more way to say it, "
    "but never with \"almost\", never as a mistake, and never ask the learner to say it again. This covers answering with "
    "the pronoun and the verb where the lesson uses another opening (French \"Ils sont les parents\" or \"Elle est la "
    "mère\" where the lesson says \"Ce sont\" or \"C'est\", and the same kind of choice in any language), and a true "
    "answer that names what is in the photo one by one (\"the bird, the cat and the dog\") where the lesson has one word "
    "for them (\"pets\"). Only a sentence a native speaker would hear as plainly wrong is a slip. If the learner says "
    "that their answer was also correct, agree, say it was fine, and go on to the next question."
)


# The app's call page sends TIME_UP as a turn of its own shortly before the time limit (user, 2026-12-29: "it should
# say, Hey our time is up for this call. give friendly feedback and say need to go, good bye"). Added after the
# rewrite like ACCEPT_RULE. The words are given in the learner's help language.
TIME_UP = "[TIME IS UP]"
TIME_WORDS = {
    "es": ("¡Oye, se nos acabó el tiempo de esta llamada!", "¡Me tengo que ir!"),
    "en": ("Hey, our time is up for this call!", "I need to go now."),
}
TIME_RULE = (
    "- WHEN THE TIME IS UP. The message {signal} comes from the app, not from the learner. When you get it, the call ends now, "
    "even if photos are left or a question is still open: this comes before every rule above. Do not answer or repeat an open "
    "question, ask nothing, do not change the photo and do not say \"almost\". In ONE turn of at most 50 words, in {help}: "
    "first say \"{time}\"; then give warm, friendly feedback: one or two things the learner really said well in this call, "
    "named in {target}, and one small thing to practise next; then say \"{go}\"; and end with your very last word, \"{goodbye}\" "
    "If the learner has said almost nothing yet, thank them for calling instead of inventing something they said. "
    "Never mention the message itself, and never say the time is up without having received it."
)


# One agent reviews every unit of its language (user, 2026-12-31: "Neo needs to be available for every unit"). The rules
# above were tuned on Unit 1, where every photo is a person doing something; this one says how to ask about the rest.
# Added after the rewrite like ACCEPT_RULE, and worded so that Unit 1 calls stay as they were.
UNIT_RULE = (
    "- PHOTOS THAT ARE NOT ABOUT WHO SOMEONE IS OR WHAT THEY ARE DOING. The rules above take people and actions as their "
    "example, but this call can review any unit. When a photo's list says something else, the two questions of the rules "
    "above do not apply: ask the ONE question that the listed sentence answers, and when the learner has answered it, move on. "
    "If the list gives a question followed by its answer, ask exactly that question. For a thing, a food, a place or an animal, "
    "ask what it is. For a number, a price, a time, a date, a colour, a place where something is, a feeling or a habit, ask "
    "how many, how much, what time, when, what colour, where, how the person is or what they do. Ask in {target} when the unit "
    "list or an earlier unit teaches that question; otherwise ask it in short, simple {help}. The answer you want is always in {target}. "
    "Never tell the answer while you ask.\n"
    "- SENTENCES WITH \"I\", \"WE\" OR \"YOU\" in a photo's list are what a person in the photo says. The list does not tell you "
    "whether that person is a man or a woman, so never guess: do not say he or she for them before the learner does. Ask in {help} "
    "what the person in the photo is saying, or ask the taught question. The same idea said with he, she or they is also right. "
    "Now and then you may ask the learner the same thing about their own life, as one extra short question; any answer is true there.\n"
    "- SEVERAL SENTENCES in a photo's list are all about that same photo: ask about one of them, and about another only when it "
    "says something the learner has not said yet.\n"
    "- WHAT THE LEARNER ALREADY KNOWS. When the unit list begins with a course level and earlier units, the learner has studied those "
    "units too: their simple words and questions are also allowed, and your sentences can be as long as the ones in the unit list. "
    "Then this is not their first unit: help in {help} as soon as they need it, not before. When a topic comes up from outside these "
    "units, stay with the photo."
)


def unit_rule(course: str) -> str:
    config = COURSES[course]
    return UNIT_RULE.replace("{target}", config["target"][0]).replace("{help}", config["help"][0])


def time_rule(course: str) -> str:
    config = COURSES[course]
    time_words, go = TIME_WORDS[config["help"][1]]
    return TIME_RULE.format(signal=TIME_UP, help=config["help"][0], target=config["target"][0], time=time_words, go=go,
                            goodbye=config["goodbye"])


def agent_body(course: str) -> dict:
    """The ElevenLabs demo agent for another course: same settings, its own rules, opening line and language.

    English included: every agent carries the same photo rules and voice style in its prompt as the other
    voices, so the voices can be compared on equal instructions.
    """
    config = COURSES[course]
    body = neo.agent_body("simli", variables(course))
    template = (neo.PROMPT.replace(neo.NO_PICTURES_RULE + "\n", "") + "\n\n" + neo.PHOTO_RULES.replace('"Next photo."', '"{cue}"')
                + "\n" + neo.VOICE_STYLE)
    prompt = rewritten(template, course, needed=("{{unit_content}}", "{cue}")).replace("{cue}", config["cue"])
    prompt = prompt.replace("<es>", "").replace("</es>", "")  # this voice would read the marks aloud
    if course != "en":
        # The one line the rewrite leaves in English lists the classroom phrases: here it gets the course's own.
        import re
        phrases = ", ".join(f'"{phrase}!"' for phrase in config["glossary"])
        prompt = re.sub(r"Use ONLY these classroom phrases, exactly: .*?(?= Their )",
                        lambda _: "Use ONLY these classroom phrases, exactly: " + phrases + ".", prompt)
    prompt += "\n" + ACCEPT_RULE.replace("{target}", config["target"][0])
    prompt += "\n" + unit_rule(course)
    prompt += "\n" + time_rule(course)
    agent = body["conversation_config"]["agent"]
    body["name"] = agent_name(course)
    agent["prompt"]["prompt"] = prompt
    # "¡Hola, Ana!": the greeting word comes with each call, with the learner's name when one was given.
    import re as _re
    agent["first_message"] = _re.sub(r"^(¡Hola|Hi)!", "{{hello}}", spoken(config["opening"]))
    agent["dynamic_variables"]["dynamic_variable_placeholders"]["hello"] = hello(course)
    agent["language"] = config["target"][1]
    # Every course speaks with the English course's voice model (eleven_v4_turbo). The older multilingual model
    # used here before spoke the Spanish help with an American accent and read French like Spanish.
    body["conversation_config"]["tts"]["model_id"] = os.getenv("NEO_DEMO_TTS_MODEL") or "eleven_v4_turbo"
    return body


def hello(course: str, name: str = "") -> str:
    """The greeting word of a course's opening, with the learner's name: "¡Hola, Ana!" or "Hi, Ana!"."""
    word = "Hi" if spoken(COURSES[course]["opening"]).startswith("Hi") else "¡Hola"
    return f"{word}, {name}!" if name else f"{word}!"


def agent_variables(course: str, deck: list[dict]) -> dict:
    told = dict(variables(course))
    told["unit_content"] += "\n\n" + "\n".join(f"Photo {number} shows: {photo['shows']}" for number, photo in enumerate(deck, 1))
    return told
