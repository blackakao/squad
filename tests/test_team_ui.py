"""The retired team editor must not be exposed alongside user management."""
import unittest
from pathlib import Path


class TeamUI(unittest.TestCase):
    def test_user_management_replaces_editor_not_battle_selection(self):
        root = Path(__file__).resolve().parents[1]
        html = (root / "index.html").read_text(encoding="utf8")
        self.assertNotIn("showPage('team')", html)
        self.assertNotIn('id="teamPage"', html)
        self.assertIn("showPage('users')", html)
        self.assertNotIn('id="battleTeamButtons"', html)
        self.assertIn('id="battleDuelPlayer"', html)
        users = (root / "js/users.js").read_text(encoding="utf8")
        self.assertIn("무작위 유저 생성", users)
        self.assertNotIn('name="guild"', users)
