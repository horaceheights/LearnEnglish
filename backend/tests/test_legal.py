import unittest
from unittest.mock import patch

from backend.app import legal


class LegalPageTests(unittest.TestCase):
    def test_privacy_policy_discloses_core_data_processing(self):
        page = legal.privacy_policy_html()

        self.assertIn("Política de privacidad", page)
        self.assertIn("grabaciones de voz", page)
        self.assertIn("Microsoft Azure Speech", page)
        self.assertIn("Sentry", page)
        self.assertIn("OpenRouter", page)
        self.assertIn("Microsoft Azure y Google Cloud para las funciones opcionales de IA", page)
        self.assertIn("sin su contenido", page)
        self.assertIn("editar el texto antes", page)
        self.assertIn("Dictado opcional", page)
        self.assertIn("No guardamos la foto", page)
        self.assertIn('/delete-account', page)

    def test_deletion_page_identifies_data_and_in_app_steps(self):
        page = legal.account_deletion_html()

        self.assertIn("Eliminar mi perfil y mis datos", page)
        self.assertIn("progreso", page)
        self.assertIn("intentos y respuestas", page)

    def test_privacy_policy_discloses_neo_call_providers(self):
        for lang in ("es", "en"):
            page = legal.privacy_policy_html(lang)

            self.assertIn("Neo", page)
            self.assertIn("ElevenLabs", page)
            self.assertIn("Simli", page)

    def test_english_pages_are_served_on_request(self):
        privacy = legal.privacy_policy_html("en")
        deletion = legal.account_deletion_html("en-US")

        self.assertIn('<html lang="en">', privacy)
        self.assertIn("Privacy policy", privacy)
        self.assertIn("Microsoft Azure Speech", privacy)
        self.assertIn("OpenRouter", privacy)
        self.assertIn("Microsoft Azure and Google Cloud for the optional AI features", privacy)
        self.assertIn("without its content", privacy)
        self.assertIn('/delete-account?lang=en', privacy)
        self.assertIn('href="/privacy">Español</a>', privacy)
        self.assertIn("Delete your profile and your data", deletion)
        self.assertIn("Eliminar mi perfil y mis datos", deletion)

    def test_spanish_stays_the_default_and_links_to_english(self):
        for lang in (None, "", "es", "fr"):
            page = legal.privacy_policy_html(lang)

            self.assertIn('<html lang="es">', page)
            self.assertIn('href="/privacy?lang=en">English</a>', page)

    def test_privacy_policy_states_an_adult_audience(self):
        self.assertIn("18 años o más", legal.privacy_policy_html())
        self.assertIn("aged 18 or older", legal.privacy_policy_html("en"))
        for lang in ("es", "en"):
            self.assertNotIn("13", legal.privacy_policy_html(lang).split("</style>")[1])

    def test_support_email_is_escaped_before_rendering(self):
        with patch.object(legal, "SUPPORT_EMAIL", 'support@example.com"><script>'):
            page = legal.account_deletion_html()

        self.assertNotIn("<script>", page)
        self.assertIn("support@example.com&quot;&gt;&lt;script&gt;", page)


if __name__ == "__main__":
    unittest.main()
