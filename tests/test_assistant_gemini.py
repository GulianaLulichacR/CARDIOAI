from __future__ import annotations

from unittest.mock import MagicMock, patch

from backend.app.services.gemini_assistant import (
    build_action_confirmation,
    detect_local_actions,
    query_gemini,
    validate_action,
)
from backend.app.services.rag import answer_question


def test_validate_action_normalizes_and_rejects_invalid():
    assert validate_action("set_theme", {"theme": "DARK"}) == {
        "type": "set_theme",
        "payload": {"theme": "dark"},
    }
    assert validate_action("set_language", {"language": "en"}) == {
        "type": "set_language",
        "payload": {"language": "en"},
    }
    assert validate_action("navigate_to", {"route": "/prediction"}) == {
        "type": "navigate_to",
        "payload": {"route": "/prediction"},
    }
    assert validate_action("set_tts", {"enabled": True}) == {
        "type": "set_tts",
        "payload": {"enabled": True},
    }
    assert validate_action("navigate_to", {"route": "/admin-secret"}) is None
    assert validate_action("unknown_tool", {"x": 1}) is None


def test_detect_local_actions_commands():
    assert detect_local_actions("Modo oscuro") == [
        {"type": "set_theme", "payload": {"theme": "dark"}}
    ]
    assert detect_local_actions("Cambia a Inglés") == [
        {"type": "set_language", "payload": {"language": "en"}}
    ]
    assert detect_local_actions("Ir a predicción") == [
        {"type": "navigate_to", "payload": {"route": "/prediction"}}
    ]
    assert detect_local_actions("Activar lectura en voz alta") == [
        {"type": "set_tts", "payload": {"enabled": True}}
    ]
    assert detect_local_actions("¿Qué es SHAP?") == []


def test_build_action_confirmation_switches_to_target_language():
    msg, eff = build_action_confirmation(
        [{"type": "set_language", "payload": {"language": "en"}}],
        "es",
    )
    assert eff == "en"
    assert "English" in msg


def test_query_gemini_parses_function_calls(monkeypatch):
    from backend.app import config

    monkeypatch.setattr(config.settings, "llm_provider", "gemini")
    monkeypatch.setattr(config.settings, "gemini_api_key", "fake-key")
    monkeypatch.setattr(config.settings, "gemini_model", "gemini-2.5-flash")

    fake_resp = MagicMock()
    fake_resp.json.return_value = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {"functionCall": {"name": "set_theme", "args": {"theme": "dark"}}},
                        {"functionCall": {"name": "set_language", "args": {"language": "en"}}},
                    ]
                }
            }
        ]
    }
    fake_resp.raise_for_status.return_value = None

    with patch("backend.app.services.gemini_assistant.httpx.post", return_value=fake_resp) as post_mock:
        text, actions = query_gemini("Pon modo oscuro y cambia a inglés", [], {}, "es")

    assert post_mock.called
    assert text is None
    assert actions == [
        {"type": "set_theme", "payload": {"theme": "dark"}},
        {"type": "set_language", "payload": {"language": "en"}},
    ]


def test_answer_question_clinical_refusal_skips_gemini(monkeypatch):
    from backend.app import config

    monkeypatch.setattr(config.settings, "llm_provider", "gemini")
    monkeypatch.setattr(config.settings, "gemini_api_key", "fake-key")

    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = None
    db.query.return_value.filter.return_value.count.return_value = 0
    db.query.return_value.filter.return_value.scalar.return_value = 0
    db.query.return_value.scalar.return_value = 0
    db.query.return_value.filter.return_value.order_by.return_value.all.return_value = []

    with patch("backend.app.services.rag.query_gemini") as gem_mock:
        res = answer_question(db, None, "¿Qué medicamento y dosis debo tomar?", language="es")

    gem_mock.assert_not_called()
    assert res["mode"] == "rechazo_seguro"
    assert res["actions"] == []
