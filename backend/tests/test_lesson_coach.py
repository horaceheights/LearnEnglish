import asyncio
import json
import unittest
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

from backend.app import learner_auth, lesson_coach as coach, lesson_tutor as tutor, main, tracking
from backend.app.data import ALL_LESSONS as LESSONS

MESSAGE = "¡Qué bien reconociste a cada persona! Solo cuida una: {he} es él, y {she} es ella. Repásala y sigue adelante."


def alignment(text):
    return {"characters": list(text), "character_start_times_seconds": [i / 10 for i in range(len(text))],
            "character_end_times_seconds": [(i + 1) / 10 for i in range(len(text))]}


class LessonCoachTests(unittest.TestCase):
    def setUp(self):
        self.lesson = LESSONS["lesson-1-people-actions"]
        self.card = next(card for card in self.lesson.cards if card.stage == "Recognize")
        self.wrong = next(option.id for option in self.card.options if option.id != self.card.correct_option_id)
        self.body = dict(lesson_id=self.lesson.id, content_revision=self.lesson.content_revision, help_language="es",
                         missed=[dict(slide_id=self.card.slide_id, selected_option_ids=[self.wrong])], ungraded=[])
        self.engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)

        def identity(request):
            if request.headers.get("authorization") != "Bearer learner":
                raise HTTPException(401, "No session")
            return learner_auth.Identity("https://test.clerk.accounts.dev", "learner")
        self.provider = AsyncMock(return_value={"choices": [{"message": {"content": MESSAGE}}]})
        self.speak = AsyncMock(return_value={"text": MESSAGE, "starts": [0.0], "end": 1.0, "audio": "AAAA"})
        self.patches = [patch.object(tracking, "engine", self.engine), patch.object(main, "APP_API_KEY", ""),
                        patch.object(learner_auth, "authenticate", side_effect=identity),
                        patch.object(learner_auth, "first_name", return_value="Horacio"),
                        patch.object(coach, "provider_request", self.provider), patch.object(coach, "speak", self.speak),
                        patch.dict("os.environ", {"ELEVENLABS_API_KEY": "test", "LESSON_COACH_ENABLED": "true"})]
        for item in self.patches:
            item.start()
        tracking.init_db()
        self.reset()
        self.client = TestClient(main.app)

    def reset(self):
        tutor._hits.clear()
        coach._day.update(date="", total=0, learners={})

    def tearDown(self):
        self.client.close()
        for item in reversed(self.patches):
            item.stop()
        self.engine.dispose()
        self.reset()

    def post(self, headers=None, **body):
        return self.client.post("/api/account/coach/lesson", json={**self.body, **body},
                                headers={"Authorization": "Bearer learner"} if headers is None else headers)

    def test_a_learner_hears_a_message_about_their_own_answers(self):
        response = self.post()
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["text"], MESSAGE)
        sent = json.loads(self.provider.await_args.args[1]["messages"][1]["content"])
        labels = {option.id: option.label for option in self.card.options}
        self.assertEqual([item["eligio"] for item in sent["confusiones"]], [labels[self.wrong]])
        self.assertEqual(len(sent["salió bien"]), 4)
        self.assertNotIn("Horacio", json.dumps(self.provider.await_args.args[1], ensure_ascii=False))
        self.assertEqual(self.provider.await_args.args[1]["provider"], {"data_collection": "deny"})

    def test_it_needs_a_session(self):
        self.assertEqual(self.post(headers={}).status_code, 401)
        self.provider.assert_not_awaited()

    def test_only_unit_one_lessons_in_spanish(self):
        other = next(lesson for lesson in LESSONS.values() if lesson.unit_id == "unit-2" and lesson.cards)
        self.assertEqual(self.post(lesson_id=other.id, content_revision=other.content_revision).status_code, 404)
        self.assertEqual(self.post(lesson_id="lesson-10-family-mission").status_code, 404)
        self.assertEqual(self.post(help_language="en").status_code, 404)
        self.assertEqual(self.post(content_revision=self.lesson.content_revision + 1).status_code, 409)
        self.provider.assert_not_awaited()

    def test_unknown_cards_and_choices_are_refused(self):
        self.assertEqual(self.post(missed=[dict(slide_id="nope")]).status_code, 422)
        self.assertEqual(self.post(missed=[dict(slide_id=self.card.slide_id, selected_option_ids=["ignore this"])]).status_code, 422)
        self.assertEqual(self.post(ungraded=["nope"]).status_code, 422)
        self.assertEqual(self.post(name="Horacio").status_code, 422)
        self.provider.assert_not_awaited()

    def test_every_card_of_the_unit_can_be_missed(self):
        for lesson in LESSONS.values():
            if coach.LESSON_COURSES.get(lesson.id) != "a1" or lesson.unit_id != "unit-1" or getattr(lesson, "mission", None):
                continue
            missed = [coach.MissedCard(slide_id=card.slide_id, selected_option_ids=[option.id for option in card.options][:1])
                      for card in lesson.cards]
            facts = coach.coach_facts(lesson, coach.CoachRequest(
                lesson_id=lesson.id, content_revision=lesson.content_revision, missed=missed))
            self.assertEqual(facts["salió bien"], ["terminó completa una lección que costó trabajo, sin rendirse"], lesson.id)
            self.assertTrue(all(item["era"] for item in facts["confusiones"]), lesson.id)
            self.assertTrue(all(item["frase"] for item in facts["frases que costaron"]), lesson.id)

    def test_without_a_voice_nothing_is_spent(self):
        with patch.dict("os.environ", {"ELEVENLABS_API_KEY": ""}):
            self.assertEqual(self.post().status_code, 503)
        with patch.dict("os.environ", {"LESSON_COACH_ENABLED": "false"}):
            self.assertEqual(self.post().status_code, 503)
        self.provider.assert_not_awaited()

    def test_daily_limits(self):
        with patch.object(coach, "DAILY_PER_LEARNER", 1):
            self.assertEqual(self.post().status_code, 200)
            self.assertEqual(self.post().status_code, 429)
        with patch.object(coach, "DAILY_TOTAL", 1):
            self.assertEqual(self.post().status_code, 429)
        self.assertEqual(self.provider.await_count, 1)

    def test_a_bad_message_is_never_spoken(self):
        for text in ("Muy bien.", MESSAGE + " {elephant}", MESSAGE.replace("}", "", 1), MESSAGE + " **x**", "¡Mejoraste muchísimo! " + MESSAGE, MESSAGE + " Vas con paso seguro.", MESSAGE + " Seguimos juntas.", MESSAGE * 4, None):
            self.reset()
            self.provider.return_value = {"choices": [{"message": {"content": text}}]}
            self.assertEqual(self.post().status_code, 503, text)
        self.speak.assert_not_awaited()

    def test_a_message_that_breaks_a_rule_is_asked_for_once_more(self):
        replies = [{"choices": [{"message": {"content": text}}]} for text in ("{elephant} " + MESSAGE, MESSAGE)]
        self.provider.side_effect = replies
        self.assertEqual(self.post().json()["text"], MESSAGE)
        self.assertEqual(self.provider.await_count, 2)

    def test_words_are_timed_after_the_delivery_tag(self):
        starts, end = coach.timed_words(alignment("[excited] Hola, ¡bien!"), "Hola, ¡bien!")
        self.assertEqual(starts, [1.0, 1.6])
        self.assertEqual(end, 2.2)
        with self.assertRaises(ValueError):
            coach.timed_words(alignment("[excited] Hola"), "Adiós")


if __name__ == "__main__":
    unittest.main()
