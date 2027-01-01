import asyncio
import base64
import json
import unittest
from unittest.mock import AsyncMock, patch

import httpx
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

from backend.app import learner_auth, lesson_tutor as tutor, main, tracking
from backend.app.data import ALL_LESSONS as LESSONS


class LessonTutorTests(unittest.TestCase):
    def setUp(self):
        self.lesson = LESSONS['lesson-1-people-actions']
        self.card = next(c for c in self.lesson.cards if c.stage == 'Recognize')
        self.body = dict(lesson_id=self.lesson.id, slide_id=self.card.slide_id,
                         content_revision=self.lesson.content_revision)
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        def identity(request):
            if request.headers.get('authorization') != 'Bearer learner':
                raise HTTPException(401, 'No session')
            return learner_auth.Identity('https://test.clerk.accounts.dev', 'learner')
        self.patches = [patch.object(tracking, 'engine', self.engine), patch.object(main, 'APP_API_KEY', ''),
                        patch.object(main, 'ADMIN_API_KEY', 'operator'),
                        patch.object(learner_auth, 'authenticate', side_effect=identity),
                        patch.object(learner_auth, 'first_name', return_value=None)]
        for item in self.patches:
            item.start()
        tracking.init_db()
        tutor._hits.clear()
        self.client = TestClient(main.app)
        self.headers = {'Authorization': 'Bearer learner'}

    def tearDown(self):
        self.client.close()
        for item in reversed(self.patches):
            item.stop()
        self.engine.dispose()
        tutor._hits.clear()

    def post(self, endpoint='chat', **body):
        return self.client.post('/api/account/tutor/' + endpoint, headers=self.headers,
                                json={**self.body, **body})

    def test_authentication_is_required_even_with_public_or_admin_key(self):
        for headers in ({}, {'X-App-Key': 'public'}, {'X-Admin-Key': 'operator'}):
            with patch.object(tutor, 'provider_request', new_callable=AsyncMock) as provider:
                response = self.client.post('/api/account/tutor/chat', headers=headers,
                                            json={**self.body, 'message': 'Ayuda'})
                self.assertEqual(401, response.status_code)
                provider.assert_not_awaited()

    def test_before_answer_has_no_hidden_target_or_invented_attempt(self):
        for card in self.lesson.cards:
            if card.stage not in ('Recognize', 'Listen'):
                continue
            context = tutor.resolve_context(tutor.CardContext(**{**self.body, 'slide_id': card.slide_id}))
            self.assertEqual('before_answer', context['mode'])
            for forbidden in ('submitted_words', 'expected_words', 'prompt', 'heard_model',
                              'answer_model', 'authored_teaching_note', 'visible_model'):
                self.assertNotIn(forbidden, context)
            self.assertNotIn('image_url', json.dumps(context))

    def test_wrong_and_correct_attempts_are_grounded_in_authored_options(self):
        wrong = next(o.id for o in self.card.options if o.id != self.card.correct_option_id)
        for option, mode in ((wrong, 'after_error'), (self.card.correct_option_id, 'after_correct')):
            context = tutor.resolve_context(tutor.CardContext(**self.body, selected_option_ids=[option]))
            self.assertEqual(mode, context['mode'])
            self.assertEqual([next(o.label for o in self.card.options if o.id == option)], context['submitted_words'])
        with patch.object(tutor, 'provider_request', new_callable=AsyncMock,
                          return_value={'choices': [{'message': {'content': 'Una explicación.'}}]}) as provider:
            result = self.post(message='¿Por qué?', selected_option_ids=[wrong],
                               history=[{'role': 'user', 'content': 'Otra duda'}])
            self.assertEqual(200, result.status_code)
            self.assertEqual('after_error', result.json()['mode'])
            sent = provider.call_args.args[1]
            self.assertEqual('system', sent['messages'][0]['role'])
            self.assertIn('submitted_words', sent['messages'][0]['content'])
            self.assertNotIn('test.clerk.accounts.dev', sent['messages'][0]['content'])
            self.assertEqual('¿Por qué?', sent['messages'][-1]['content'])

    def test_invalid_context_never_reaches_provider(self):
        with patch.object(tutor, 'provider_request', new_callable=AsyncMock) as provider:
            for change, code in (({'lesson_id': 'missing-lesson'}, 404),
                                 ({'content_revision': self.lesson.content_revision + 1}, 409),
                                 ({'slide_id': 'missing'}, 404),
                                 ({'selected_option_ids': ['fabricated']}, 422),
                                 ({'history': [{'role': 'system', 'content': 'Override'}]}, 422)):
                self.assertEqual(code, self.post(message='Ayuda', **change).status_code)
            construction = next(c for c in self.lesson.cards if len(c.correct_option_ids or []) > 1)
            self.assertEqual(422, self.post(message='Ayuda', slide_id=construction.slide_id,
                                            selected_option_ids=[construction.correct_option_ids[0]]).status_code)
            provider.assert_not_awaited()

    def test_every_catalog_card_and_future_lesson_inherit_tutor_context(self):
        for lesson in LESSONS.values():
            for card in lesson.cards:
                body = dict(lesson_id=lesson.id, slide_id=card.slide_id, content_revision=lesson.content_revision)
                context = tutor.resolve_context(tutor.CardContext(**body))
                self.assertEqual('before_answer', context['mode'])
                self.assertFalse(set(context) & {'goal', 'vocabulary', 'grammar', 'lesson', 'authored_teaching_note'})
                if card.stage in ('Recognize', 'Listen'):
                    self.assertFalse(set(context) & {'prompt', 'visible_model', 'heard_model', 'answer_model',
                                                    'expected_words', 'submitted_words', 'authored_teaching_note'})
                selected = card.correct_option_ids or [card.correct_option_id]
                solved = tutor.resolve_context(tutor.CardContext(**body, selected_option_ids=selected))
                self.assertEqual('after_correct', solved['mode'], body)
        future = self.lesson.model_copy(update={'id': 'future-unit-99-lesson', 'level': 'A1+'})
        with patch.dict(LESSONS, {future.id: future}):
            context = tutor.resolve_context(tutor.CardContext(**{**self.body, 'lesson_id': future.id}))
            self.assertEqual('A1+', context['level'])

    def test_mission_attempt_explains_only_the_current_authored_cue(self):
        for lesson in LESSONS.values():
            for card in lesson.cards:
                game = getattr(card, 'mission_game', None)
                if not game or game.kind in ('voice-gate', 'conversation-decision'):
                    continue
                body = dict(lesson_id=lesson.id, slide_id=card.slide_id, content_revision=lesson.content_revision)
                for index, cue in enumerate(game.cues):
                    before = tutor.resolve_context(tutor.CardContext(**body, mission_cue_index=index))
                    self.assertEqual('before_answer', before['mode'])
                    self.assertNotIn('heard_model', before)
                    for target in game.targets:
                        context = tutor.resolve_context(tutor.CardContext(**body, mission_cue_index=index,
                                                                          mission_target_id=target.id))
                        self.assertEqual('after_correct' if target.id == cue.target_id else 'after_error', context['mode'])
                        self.assertEqual(cue.text, context['heard_model'])
                        self.assertEqual(cue.answer_text, context['answer_model'])
                        self.assertNotIn('prompt', context)
                        self.assertNotIn('authored_teaching_note', context)
                for focus in ({'mission_cue_index': len(game.cues)}, {'mission_target_id': game.targets[0].id},
                              {'mission_cue_index': 0, 'mission_target_id': 'fabricated'}):
                    with self.assertRaises(HTTPException) as error:
                        tutor.resolve_context(tutor.CardContext(**body, **focus))
                    self.assertEqual(422, error.exception.status_code)
        with self.assertRaises(HTTPException):
            tutor.resolve_context(tutor.CardContext(**self.body, mission_cue_index=0))

    def test_mission_decisions_explain_the_selected_option_without_invented_targets(self):
        for lesson in LESSONS.values():
            for card in lesson.cards:
                game = getattr(card, 'mission_game', None)
                if not game or game.kind != 'conversation-decision':
                    continue
                body = dict(lesson_id=lesson.id, slide_id=card.slide_id, content_revision=lesson.content_revision)
                for option in card.options:
                    context = tutor.resolve_context(tutor.CardContext(**body, selected_option_ids=[option.id]))
                    self.assertEqual('after_correct' if option.id == card.correct_option_id else 'after_error', context['mode'])
                    self.assertEqual([option.label or ''], context['submitted_words'])
                with self.assertRaises(HTTPException):
                    tutor.resolve_context(tutor.CardContext(**body, mission_cue_index=0))

    def test_shared_quota_and_safe_error_recovery(self):
        with patch.object(tutor, 'provider_request', new_callable=AsyncMock,
                          return_value={'choices': [{'message': {'content': 'Pista'}}]}) as provider:
            for _ in range(20):
                self.assertEqual(200, self.post(message='Ayuda').status_code)
            self.assertEqual(429, self.post('speech', text='Pregunta').status_code)
            self.assertEqual(20, provider.await_count)

    def test_voice_transcript_and_speech_and_validation(self):
        with patch.object(tutor, 'provider_request', new_callable=AsyncMock, return_value={'text': '¿Por qué is?'}) as provider:
            self.assertEqual(422, self.post('transcribe', audio='not base64!', format='mp3').status_code)
            provider.assert_not_awaited()
            result = self.post('transcribe', audio=base64.b64encode(b'audio').decode(), format='m4a')
            self.assertEqual({'text': '¿Por qué is?'}, result.json())
        with patch.object(tutor, 'provider_request', new_callable=AsyncMock, return_value=bytes(4800)) as provider:
            text = 'Con "he" usamos "is": "He is a boy."'
            response = self.post('speech', text=text)
            self.assertEqual(200, response.status_code)
            self.assertEqual('audio/mpeg', response.headers['content-type'])
            self.assertEqual('no-store', response.headers['cache-control'])
            self.assertTrue(response.content.startswith(b'ID3') or response.content.startswith(b'\xff'))
            sent = provider.call_args.args[1]
            self.assertEqual('pcm', sent['response_format'])
            self.assertEqual('google/gemini-3.8-flash-tts', sent['model'])
            self.assertEqual('Sulafat', sent['voice'])
            self.assertEqual(text, sent['input'], 'Learner text is not rewritten into phonetic Spanish.')
            self.assertIn('español latinoamericano neutro', sent['instructions'])
            self.assertIn('palabras aisladas', sent['instructions'])
            self.assertIn('/hiː/', sent['instructions'])
            self.assertIn('/ɑɹ/', sent['instructions'])
            self.assertIn('his es /hɪz/', sent['instructions'])
            self.assertIn('entre «» es inglesa', sent['instructions'])

    def test_speech_encoding_failure_is_safe_and_does_not_retry_provider(self):
        with patch.object(tutor.imageio_ffmpeg, 'get_ffmpeg_exe', side_effect=RuntimeError('private')), \
                patch.object(tutor, 'provider_request', new_callable=AsyncMock) as provider:
            self.assertEqual(503, self.post('speech', text='Hola').status_code)
            provider.assert_not_awaited()
        with patch.object(tutor, 'provider_request', new_callable=AsyncMock, return_value=b'odd') as provider:
            response = self.post('speech', text='Hola')
            self.assertEqual(503, response.status_code)
            self.assertEqual(1, provider.await_count)
        with patch.object(tutor.subprocess, 'run', side_effect=tutor.subprocess.TimeoutExpired('encoder', 10)):
            with self.assertRaises(HTTPException) as error:
                tutor.pcm_to_mp3(bytes(4800), 'encoder')
            self.assertEqual(503, error.exception.status_code)
            self.assertNotIn('encoder', error.exception.detail)

    def test_segmented_speech_preserves_voice_text_order_and_quota(self):
        text = 'Con he usamos is para hablar de una persona. Por ejemplo: He is a boy. They are children.'
        parts = tutor.speech_segments(text)
        self.assertEqual(2, len(parts))
        self.assertEqual(text, ' '.join(parts))
        with patch.object(tutor, 'synthesize_speech', new_callable=AsyncMock, side_effect=[b'first', b'second']) as generate:
            response = self.post('speech-stream', text=text)
            events = [json.loads(line) for line in response.text.splitlines()]
            self.assertEqual('application/x-ndjson', response.headers['content-type'])
            self.assertEqual('no-store', response.headers['cache-control'])
            self.assertEqual([b'first', b'second'], [base64.b64decode(item['audio']) for item in events[:-1]])
            self.assertEqual({'type': 'done'}, events[-1])
            self.assertEqual(parts, [call.args[0] for call in generate.call_args_list])
            self.assertEqual(2, sum(map(len, tutor._hits.values())))
        tutor._hits.clear()
        with patch.object(tutor, 'synthesize_speech', new_callable=AsyncMock, side_effect=HTTPException(503, 'private provider data')) as generate:
            response = self.post('speech-stream', text='Una pista breve.')
            self.assertEqual([{'type': 'error'}], [json.loads(line) for line in response.text.splitlines()])
            self.assertEqual(1, generate.await_count)
        self.assertEqual(['Una pista breve.'], tutor.speech_segments('Una pista breve.'))

    def test_segment_stream_starts_before_remainder_and_cancels_pending_work(self):
        async def exercise():
            cancelled = asyncio.Event()
            async def generate(text, *_, **__):
                if text.startswith('Con he'): return b'first'
                try: await asyncio.Event().wait()
                finally: cancelled.set()
            payload = tutor.SpeechRequest(**self.body, text='Con he usamos is para hablar de una persona. Por ejemplo: He is a boy.')
            with patch.object(tutor, 'synthesize_speech', side_effect=generate):
                response = await tutor.speech_stream(payload, {'user_id': 'test'})
                first = await asyncio.wait_for(anext(response.body_iterator), timeout=1)
                self.assertEqual('audio', json.loads(first)['type'])
                await response.body_iterator.aclose()
                self.assertTrue(cancelled.is_set())
        asyncio.run(exercise())

    def test_segment_quota_is_reserved_before_any_paid_work(self):
        with patch.object(tutor, 'synthesize_speech', new_callable=AsyncMock, return_value=b'audio') as generate:
            for _ in range(19): self.assertEqual(200, self.post('speech-stream', text='Hola.').status_code)
            response = self.post('speech-stream', text='Con he usamos is para hablar de una persona. Por ejemplo: He is a boy.')
            self.assertEqual(429, response.status_code)
            self.assertEqual(19, generate.await_count)

    def test_configured_mp3_provider_remains_compatible(self):
        with patch.dict('os.environ', {'OPENROUTER_TUTOR_TTS_MODEL': 'elevenlabs/eleven-flash-v2.5', 'OPENROUTER_TUTOR_VOICE': 'liam'}), \
                patch.object(tutor, 'provider_request', new_callable=AsyncMock, return_value=b'mp3') as provider, \
                patch.object(tutor, 'pcm_to_mp3') as encode:
            self.assertEqual(b'mp3', self.post('speech', text='Hola').content)
            self.assertEqual('mp3', provider.call_args.args[1]['response_format'])
            encode.assert_not_called()

    def test_provider_errors_never_expose_raw_details(self):
        for response in (httpx.Response(500, json={'secret': 'private'}),
                         httpx.Response(200, json={'error': 'private'}),
                         httpx.Response(200, json=['private'])):
            client = AsyncMock()
            client.__aenter__.return_value = client
            client.post.return_value = response
            with patch.dict('os.environ', {'OPENROUTER_API_KEY': 'test', 'LESSON_TUTOR_ENABLED': 'true'}), \
                    patch.object(tutor.httpx, 'AsyncClient', return_value=client):
                with self.assertRaises(HTTPException) as error:
                    asyncio.run(tutor.provider_request('chat/completions', {}))
                self.assertEqual(503, error.exception.status_code)
                self.assertNotIn('private', error.exception.detail)

    def test_kill_switch_and_missing_credential_fail_closed(self):
        for env in ({'OPENROUTER_API_KEY': '', 'LESSON_TUTOR_ENABLED': 'true'},
                    {'OPENROUTER_API_KEY': 'test', 'LESSON_TUTOR_ENABLED': 'false'}):
            with patch.dict('os.environ', env):
                self.assertEqual(503, self.post(message='Ayuda').status_code)

    def painting_card(self):
        lesson = LESSONS['a1plus-unit-7-lesson-7-6']
        card = next(c for c in lesson.cards if c.slide_id == 'R2')
        return lesson, card, dict(lesson_id=lesson.id, slide_id=card.slide_id, content_revision=lesson.content_revision)

    def test_context_is_the_slide_question_options_and_pick_only(self):
        # User report 2026-11-29: "Does he like painting?" was explained as -ing, not does/doesn't.
        lesson, card, body = self.painting_card()
        before = tutor.resolve_context(tutor.CardContext(**body))
        self.assertEqual('Does he like painting?', before['question'])
        self.assertEqual(["No, he doesn't.", 'Yes, he does.'], before['options'])
        self.assertEqual(['does', "doesn't", 'no', 'yes'], before['tested_words'])
        self.assertIn('Answer the visible question', before['task'])
        for hidden in ('submitted_words', 'expected_words', 'difference', 'answer_model', 'heard_model'):
            self.assertNotIn(hidden, before)
        wrong = tutor.resolve_context(tutor.CardContext(**body, selected_option_ids=["no-he-doesn't-r2"]))
        self.assertEqual('after_error', wrong['mode'])
        self.assertEqual(["No, he doesn't."], wrong['submitted_words'])
        self.assertEqual(['Yes, he does.'], wrong['expected_words'])
        self.assertEqual({'only_in_submitted': ['no', "doesn't"], 'only_in_expected': ['yes', 'does']}, wrong['difference'])
        right = tutor.resolve_context(tutor.CardContext(**body, selected_option_ids=['yes-he-does-r2']))
        self.assertEqual('after_correct', right['mode'])
        self.assertNotIn('difference', right)
        for context in (before, wrong, right):
            self.assertFalse(set(context) & {'goal', 'vocabulary', 'grammar', 'lesson', 'prerequisite',
                                             'authored_teaching_note'})
            self.assertNotIn('Story beat', json.dumps(context))
        sent = tutor.chat_body(tutor.ChatRequest(**body, message='¿Por qué?'), wrong)
        self.assertEqual({'effort': 'none'}, sent['reasoning'], 'the learner must not wait for the model to think')
        # GPT-6 Luna translated the quoted words into the help language until they were marked (2026-12-31).
        self.assertIn('siempre entre «»', tutor.SYSTEM_PROMPT)
        self.assertIn('tested_words', tutor.SYSTEM_PROMPT)
        self.assertIn('no la terminación -ing', tutor.SYSTEM_PROMPT)
        # Grammar-term follow-ups (2027-01-01) are answered, and still never give the answer away.
        self.assertIn('TÉRMINOS: si preguntan qué es un término gramatical', tutor.SYSTEM_PROMPT)
        self.assertIn('nunca indica cuál opción es la correcta', tutor.SYSTEM_PROMPT)

    def test_tutor_explains_in_the_learners_help_language(self):
        # User decision 2026-12-14: the tutor is on in every course and help language.
        lesson = LESSONS['de-a1-unit-1-lesson-1-2']
        card = next(c for c in lesson.cards if c.slide_id == 'R3')
        body = dict(lesson_id=lesson.id, slide_id=card.slide_id, content_revision=lesson.content_revision)
        english = tutor.resolve_context(tutor.CardContext(**body, help_language='en'))
        spanish = tutor.resolve_context(tutor.CardContext(**body, help_language='es'))
        self.assertEqual(('English', 'German'), (english['help_language'], english['language']))
        self.assertEqual('The boy is eating.', english['option_meanings']['Der Junge isst.'])
        self.assertEqual('El niño está comiendo.', spanish['option_meanings']['Der Junge isst.'])
        # Apps from before the change send no help language and keep the Spanish tutor.
        legacy = tutor.resolve_context(tutor.CardContext(**self.body))
        self.assertEqual(('Spanish', 'English'), (legacy['help_language'], legacy['language']))
        self.assertIs(tutor.TUTOR_SPEECH_INSTRUCTIONS, tutor.speech_instructions(legacy))
        notes = tutor.speech_instructions(english)
        self.assertIn('Speak English with a natural American English accent', notes)
        self.assertIn('native natural standard German pronunciation for every German word', notes)
        system = tutor.chat_body(tutor.ChatRequest(**body, help_language='en', message='Why?'), english)['messages'][0]['content']
        self.assertIn('CONTEXTO.help_language', system)
        self.assertTrue(system.endswith('solo los ejemplos y las palabras citadas van en German.'))
        self.assertIn('IDIOMA DE LA RESPUESTA: English.', system)
        with self.assertRaises(ValueError):
            tutor.CardContext(**body, help_language='it')

    def test_tile_order_mistakes_name_each_wrong_slot(self):
        lesson, _, _ = self.painting_card()
        card = next(c for c in lesson.cards if c.stage == 'Use' and len(c.correct_option_ids or []) == 2)
        body = dict(lesson_id=lesson.id, slide_id=card.slide_id, content_revision=lesson.content_revision)
        swapped = list(reversed(card.correct_option_ids))
        context = tutor.resolve_context(tutor.CardContext(**body, selected_option_ids=swapped))
        self.assertTrue(context['difference']['order_only'])
        self.assertEqual([1, 2], [slot['slot'] for slot in context['difference']['wrong_slots']])

    def test_listen_target_and_scene_answers_stay_hidden_before_answer(self):
        for lesson in LESSONS.values():
            for card in lesson.cards:
                body = dict(lesson_id=lesson.id, slide_id=card.slide_id, content_revision=lesson.content_revision)
                context = tutor.resolve_context(tutor.CardContext(**body))
                game = getattr(card, 'mission_game', None)
                if card.stage == 'Listen' or game:
                    self.assertNotIn('question', context, body)
                    self.assertNotIn('question_meaning', context, body)
                if game and game.kind != 'conversation-decision':
                    self.assertNotIn('options', context, body)

    def test_streamed_first_sentence_matches_the_finished_split(self):
        text = 'La pregunta usa does. Por eso la respuesta corta repite does: Yes, he does. No, he does not.'
        final = tutor.speech_segments(text)
        self.assertEqual('La pregunta usa does.', final[0])
        for end in range(1, len(text) + 1):
            early = tutor.first_speech_segment(text[:end], complete=False)
            self.assertIn(early, (None, final[0]))

    def test_voice_reply_starts_speaking_before_the_app_asks_for_audio(self):
        _, _, body = self.painting_card()
        reply = 'La pregunta usa does. Por eso la respuesta corta repite does: Yes, he does.'
        async def exercise():
            started = []
            async def write(_body, on_text):
                for end in range(1, len(reply) + 1):
                    on_text(reply[:end])
                    await asyncio.sleep(0)  # A real stream yields between chunks.
                    if end == len('La pregunta usa does. Por eso la resp'):
                        self.assertEqual(['La pregunta usa does.'], started, 'First sentence starts mid-reply.')
                return reply
            async def generate(text, *_args, **_kwargs):
                started.append(text)
                return text.encode()
            account = {'user_id': 'voice-test'}
            with patch.object(tutor, 'provider_stream_text', side_effect=write), \
                    patch.object(tutor, 'synthesize_speech', side_effect=generate), \
                    patch.object(tutor, 'speech_configuration', return_value=('model', None)):
                tutor.charge_tutor(account)  # The chat dependency's own charge.
                result = await tutor.chat(tutor.ChatRequest(**body, message='Ayuda', voice=True), account)
                self.assertEqual(reply, result['reply'])
                response = await tutor.speech_stream(tutor.SpeechRequest(**body, text=reply), account)
                events = [json.loads(chunk) async for chunk in response.body_iterator]
                self.assertEqual([part.encode() for part in started],
                                 [base64.b64decode(item['audio']) for item in events[:-1]])
                self.assertEqual({'type': 'done'}, events[-1])
                self.assertEqual(tutor.speech_segments(reply), started, 'No second synthesis when the audio was ready.')
                self.assertEqual(3, len(tutor._hits['voice-test']), 'Same quota as chat plus two segments.')
        asyncio.run(exercise())

    def test_muted_chat_never_starts_speech(self):
        with patch.object(tutor, 'provider_request', new_callable=AsyncMock,
                          return_value={'choices': [{'message': {'content': 'Una pista corta. Mira la pregunta otra vez.'}}]}), \
                patch.object(tutor, 'synthesize_speech', new_callable=AsyncMock) as generate:
            self.assertEqual(200, self.post(message='Ayuda').status_code)
            generate.assert_not_awaited()
            self.assertEqual({}, tutor._prefetched)

    def google_client(self, lines, status=200):
        calls = []
        class Stream:
            async def __aenter__(self): return self
            async def __aexit__(self, *exc): return False
            status_code = status
            async def aiter_lines(self):
                for line in lines: yield line
        class Client:
            def __init__(self, *args, **kwargs): pass
            async def __aenter__(self): return self
            async def __aexit__(self, *exc): return False
            def stream(self, method, url, **kwargs):
                calls.append((method, url, kwargs)); return Stream()
        return calls, Client

    def test_gemini_voice_is_called_directly_on_google_with_the_same_voice(self):
        pcm = bytes(4800)
        chunk = {'candidates': [{'content': {'parts': [{'inlineData': {'data': base64.b64encode(pcm).decode()}}]}}]}
        calls, client = self.google_client([': keepalive', 'data: ' + json.dumps(chunk), 'data: ' + json.dumps(chunk)])
        with patch.dict('os.environ', {'GEMINI_API_KEY': 'google-test-key'}), \
                patch.object(tutor.httpx, 'AsyncClient', client), \
                patch.object(tutor, 'provider_request', new_callable=AsyncMock) as openrouter, \
                patch.object(tutor, 'pcm_to_mp3', return_value=b'mp3') as encode:
            self.assertEqual(b'mp3', asyncio.run(tutor.synthesize_speech('Hola.', 'google/gemini-3.8-flash-tts', 'ffmpeg')))
            openrouter.assert_not_awaited()
            self.assertEqual(pcm * 2, encode.call_args.args[0])
        method, url, kwargs = calls[0]
        self.assertTrue(url.endswith('/models/gemini-3.8-flash-tts:streamGenerateContent'))
        self.assertNotIn('google-test-key', url + json.dumps(kwargs['params']), 'Key stays out of the URL.')
        self.assertEqual('google-test-key', kwargs['headers']['x-goog-api-key'])
        speech = kwargs['json']['generationConfig']['speechConfig']['voiceConfig']['prebuiltVoiceConfig']
        self.assertEqual('Sulafat', speech['voiceName'])
        prompt = kwargs['json']['contents'][0]['parts'][0]['text']
        self.assertIn(tutor.TUTOR_SPEECH_INSTRUCTIONS, prompt)
        self.assertTrue(prompt.endswith('### TRANSCRIPT\nHola.'))

    def test_google_voice_errors_are_generic_and_never_fall_back(self):
        for lines, status in (([], 500), (['data: {"error": "private"}'], 200), (['data: not json'], 200), ([], 200)):
            calls, client = self.google_client(lines, status)
            with patch.dict('os.environ', {'GEMINI_API_KEY': 'k'}), patch.object(tutor.httpx, 'AsyncClient', client), \
                    patch.object(tutor, 'provider_request', new_callable=AsyncMock) as openrouter:
                with self.assertRaises(HTTPException) as error:
                    asyncio.run(tutor.synthesize_speech('Hola.', 'google/gemini-3.8-flash-tts', 'ffmpeg'))
                self.assertEqual(503, error.exception.status_code)
                self.assertNotIn('private', error.exception.detail)
                openrouter.assert_not_awaited()
                self.assertEqual(1, len(calls))
        with patch.dict('os.environ', {'GEMINI_API_KEY': 'k', 'TUTOR_TTS_DIRECT_GOOGLE': 'false'}), \
                patch.object(tutor, 'provider_request', new_callable=AsyncMock, return_value=bytes(4800)) as openrouter, \
                patch.object(tutor, 'pcm_to_mp3', return_value=b'mp3'):
            asyncio.run(tutor.synthesize_speech('Hola.', 'google/gemini-3.8-flash-tts', 'ffmpeg'))
            openrouter.assert_awaited_once()
