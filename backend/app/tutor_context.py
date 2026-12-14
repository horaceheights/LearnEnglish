"""Shared runtime/authoring contract for card-grounded tutor context. No provider calls.

The context describes this slide only: its visible question, its answer options
and, after a submitted attempt, what was picked and whether it was right. Lesson-wide
topics, word lists and authoring notes (``pedagogy_note``) are never sent: they pulled
explanations away from the slide (user decision 2026-11-29).
"""
from __future__ import annotations

import re

LANGUAGES = {"de": "German", "es": "Spanish", "fr": "French", "it": "Italian", "pt": "Brazilian Portuguese"}
# The learner's help language: the tutor explains in it (user decision 2026-12-14,
# the tutor is on in every course and help language).
HELP_LANGUAGE_NAMES = {"es": "Spanish", "en": "English", "de": "German", "fr": "French"}
_WORD = re.compile(r"[\w']+(?:-[\w']+)*", re.UNICODE)


def _words(text):
    return [word.casefold() for word in _WORD.findall(text.replace("’", "'"))]


def option_contrast(labels):
    """Words that are not shared by every option: what the choice actually tests."""
    labels = [label for label in labels if label]
    if len(labels) < 2:
        return []
    sets = [set(_words(label)) for label in labels]
    shared = set.intersection(*sets)
    return sorted(set.union(*sets) - shared)


def answer_difference(submitted, expected, ordered):
    """Exact submitted-versus-expected difference, without asking the model to guess it."""
    if ordered and len(submitted) == len(expected) and len(expected) > 1:
        slots = [{"slot": index + 1, "submitted": got, "expected": want}
                 for index, (got, want) in enumerate(zip(submitted, expected))
                 if got.casefold().strip() != want.casefold().strip()]
        same_tiles = sorted(map(str.casefold, submitted)) == sorted(map(str.casefold, expected))
        return {"wrong_slots": slots, "order_only": same_tiles} if slots else {}
    got, want = _words(" ".join(submitted)), _words(" ".join(expected))
    return {"only_in_submitted": [w for w in got if w not in want],
            "only_in_expected": [w for w in want if w not in got]}


def _help_text(part, field, help_language, translate=None):
    """The help text in the learner's help language (the lesson file's own `_i18n`
    entry, then the course's help-translation table), else the reviewed default text."""
    text = getattr(part, field, None)
    translations = (getattr(part, "model_extra", None) or {}).get(f"{field}_i18n") or {}
    return translations.get(help_language) or (translate(text) if translate and text else None) or text


def build_tutor_context(lesson, card, selected=(), cue_index=None, target_id=None, help_language="es", translate=None):
    options = {option.id: option.label or "" for option in card.options}
    expected = card.correct_option_ids or [card.correct_option_id]
    if (any(key not in options for key in expected)
            or selected and (len(selected) != len(expected) or len(set(selected)) != len(selected)
                             or any(key not in options for key in selected))):
        raise ValueError("Invalid submitted selection")
    game = getattr(card, "mission_game", None)
    if (cue_index is not None or target_id is not None) and (not game or game.kind in {"voice-gate", "conversation-decision"}):
        raise ValueError("Mission focus requires a search activity")
    if target_id is not None and (cue_index is None or selected):
        raise ValueError("A target attempt must name exactly one mission cue")
    submitted_words = [options[key] for key in selected]
    expected_words = [options[key] for key in expected]
    normalize = lambda words: [word.casefold().strip() for word in words]
    correct = normalize(submitted_words) == normalize(expected_words)
    image_bank = bool(card.options) and all(option.image_url and not option.label for option in card.options)
    if image_bank or (game and game.kind == "conversation-decision"):
        # Image-only choices intentionally have no labels: comparing two empty
        # strings would incorrectly report every distractor as a correct answer.
        correct = list(selected) == list(expected)
    unordered = bool(game and game.validation == "unordered")
    if unordered:
        correct = (sorted(selected) == sorted(expected) if image_bank else
                   sorted(normalize(submitted_words)) == sorted(normalize(expected_words)))
    language = LANGUAGES.get(getattr(card, "target_language", None), "English")
    context = {
        "level": lesson.level,
        "language": language,
        "help_language": HELP_LANGUAGE_NAMES.get(help_language, "Spanish"),
        "mode": "before_answer" if not selected else "after_correct" if correct else "after_error",
    }
    if getattr(card, "context_es", None):
        context["visible_story_context"] = _help_text(card, "context_es", help_language, translate)
    # A Listen target is heard, not shown: its text and translation stay hidden until answered.
    hidden_question = card.stage == "Listen" or bool(game)
    question_visible = card.stage not in ("Learn", "Speak") and not hidden_question
    if game and game.kind == "conversation-decision":
        context["task"] = "Listen to the complete situation and choose one useful next question, accurate report or workable proposal. Do not identify a speaker or solve every alternative."
    elif game and game.kind != "voice-gate":
        context["task"] = "Listen to the current clue and tap its matching person, group, object or place in the scene. Do not build a sentence."
        # The client reports the authored cue index after its shuffled playback order.
        if cue_index is not None and not 0 <= cue_index < len(game.cues):
            raise ValueError("Unknown mission cue")
        if target_id is not None:
            cue = game.cues[cue_index]
            target = next((item for item in game.targets if item.id == target_id), None)
            if target is None:
                raise ValueError("Unknown scene target")
            submitted = [options[key] for key in target.accepted_option_ids]
            wanted = [options[cue.option_id]]
            context.update({
                "mode": "after_correct" if target.id == cue.target_id else "after_error",
                "heard_model": cue.text, "answer_model": cue.answer_text,
                "submitted_words": submitted, "expected_words": wanted,
                "difference": answer_difference(submitted, wanted, False),
            })
            # No other clue, whole-card audio or scene geometry is disclosed.
            return context
    elif card.stage == "Learn":
        context["task"] = f"Understand the visible {language} model; no answer has been submitted."
    elif card.stage == "Speak":
        context["task"] = f"Practise saying the visible {language} model. Tutor dictation does not assess pronunciation."
    elif card.stage == "Listen":
        context["task"] = "Listen again and choose the matching option; the heard target is hidden."
    elif (card.interaction_type or "").startswith("i2t"):
        context["task"] = ("Answer the visible question by choosing the written reply that is true for the photo."
                           if card.prompt.rstrip().endswith("?") else
                           "Choose the written phrase matching the image. Do not construct a sentence.")
    elif (card.interaction_type or "").startswith("t2i"):
        context["task"] = f"Choose the image matching the {language} phrase."
    elif card.stage == "Use":
        context["task"] = "Place whole word tiles into the blank spaces in order."
        context["visible_scaffold"] = card.prompt
        question_visible = False
    else:
        raise ValueError("Activity needs a shared tutor context policy")
    if card.stage in ("Learn", "Speak"):
        context["visible_model"] = card.prompt
    if question_visible or (selected and card.stage != "Use" and not game):
        context["question"] = card.prompt
        if card.spanish_translation:
            context["question_meaning"] = _help_text(card, "spanish_translation", help_language, translate)
    labels = [option.label for option in card.options if option.label]
    # Scene-search and voice-gate labels are the answers to hidden clues: never listed.
    if labels and card.stage not in ("Learn", "Speak") and (not game or game.kind == "conversation-decision"):
        # Alphabetical, so authored order never hints at the expected option.
        context["options"] = sorted(dict.fromkeys(labels), key=str.casefold)
        meanings = {option.label: _help_text(option, "spanish_translation", help_language, translate) for option in card.options
                    if option.label and getattr(option, "spanish_translation", None)}
        if meanings:
            context["option_meanings"] = meanings
        if card.stage != "Use" and not game:
            context["tested_words"] = option_contrast(labels)
    if selected:
        context.update({"heard_model": card.audio_text,
                        "submitted_words": submitted_words, "expected_words": expected_words,
                        "answer_model": card.answer_audio_text})
        if not image_bank and not correct:
            ordered = card.stage == "Use" and not unordered
            context["difference"] = answer_difference(submitted_words, expected_words, ordered)
        if image_bank:
            context["submitted_image_option_ids"] = list(selected)
            context["expected_image_option_ids"] = list(expected)
            context["image_choice_policy"] = f"These are authored image identifiers, not words typed or spoken by the learner. Explain using the heard {language} and authored meanings; do not claim to have inspected an image."
    # Before submission: no assessment target, hidden heard text, media name or answer ID.
    return {key: value for key, value in context.items() if value not in (None, "", [], {})}


def tutor_contract_errors(lesson):
    """Future authored lessons inherit tutoring without flags or a per-lesson prompt."""
    errors = []
    if not lesson.id.strip() or not lesson.goal.strip() or not lesson.level.strip():
        errors.append("Tutor needs a lesson ID, learning goal and level.")
    seen = set()
    for card in lesson.cards:
        if not card.slide_id or not card.slide_id.strip() or card.slide_id in seen:
            errors.append(f"Tutor needs a unique stable slide ID: {card.slide_id!r}.")
        seen.add(card.slide_id)
        try:
            build_tutor_context(lesson, card)
            build_tutor_context(lesson, card, card.correct_option_ids or [card.correct_option_id])
        except (ValueError, KeyError) as error:
            errors.append(f"{card.slide_id}: {error}")
    return [f"{lesson.id}: {error}" for error in errors]
