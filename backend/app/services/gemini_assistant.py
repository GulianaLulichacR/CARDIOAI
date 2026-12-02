"""Integración con la API de Gemini y detección de comandos de interfaz.

Permite interpretar órdenes en lenguaje natural (por voz o texto) mediante
Function Calling de Gemini (p. ej. cambiar a modo oscuro, cambiar de idioma,
navegar entre módulos o controlar la lectura en voz alta) y redactar respuestas
sobre el contexto documental recuperado.
"""
from __future__ import annotations

import re
from typing import Any

import httpx

from ..config import settings

ALLOWED_ROUTES = {
    "/",
    "/patients",
    "/prediction",
    "/geography",
    "/datasets",
    "/models",
    "/assistant",
    "/reports",
    "/audit",
    "/users",
    "/docs",
}

ROUTE_LABELS = {
    "es": {
        "/": "Dashboard",
        "/patients": "Pacientes",
        "/prediction": "Predicción",
        "/geography": "Territorio",
        "/datasets": "Datasets",
        "/models": "Modelos",
        "/assistant": "Asistente",
        "/reports": "Reportes",
        "/audit": "Auditoría",
        "/users": "Usuarios",
        "/docs": "Documentación",
    },
    "en": {
        "/": "Dashboard",
        "/patients": "Patients",
        "/prediction": "Prediction",
        "/geography": "Geography",
        "/datasets": "Datasets",
        "/models": "Models",
        "/assistant": "Assistant",
        "/reports": "Reports",
        "/audit": "Audit",
        "/users": "Users",
        "/docs": "Documentation",
    },
}

UI_FUNCTION_DECLARATIONS: list[dict[str, Any]] = [
    {
        "name": "set_theme",
        "description": (
            "Cambia el tema visual de la aplicación entre modo claro ('light') y modo oscuro ('dark'). "
            "Úsalo cuando el usuario pida activar o cambiar al modo oscuro, tema oscuro, dark mode, "
            "modo claro o light mode."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "theme": {
                    "type": "STRING",
                    "enum": ["light", "dark"],
                    "description": "Tema objetivo: 'light' o 'dark'.",
                }
            },
            "required": ["theme"],
        },
    },
    {
        "name": "set_language",
        "description": (
            "Cambia el idioma de la interfaz entre español ('es') e inglés ('en'). "
            "Úsalo cuando el usuario pida cambiar a inglés, switch to English, cambiar a español, etc."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "language": {
                    "type": "STRING",
                    "enum": ["es", "en"],
                    "description": "Código de idioma objetivo: 'es' o 'en'.",
                }
            },
            "required": ["language"],
        },
    },
    {
        "name": "navigate_to",
        "description": (
            "Navega a una sección o módulo de CARDIOAI cuando el usuario pida ir, abrir o mostrar "
            "una página (Dashboard, Pacientes, Predicción, Territorio, Datasets, Modelos, Asistente, "
            "Reportes, Auditoría, Usuarios o Documentación)."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "route": {
                    "type": "STRING",
                    "enum": sorted(ALLOWED_ROUTES),
                    "description": "Ruta destino dentro de la SPA.",
                }
            },
            "required": ["route"],
        },
    },
    {
        "name": "set_tts",
        "description": (
            "Activa o desactiva la lectura automática de respuestas en voz alta (síntesis de voz)."
        ),
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "enabled": {
                    "type": "BOOLEAN",
                    "description": "true para activar la lectura en voz alta, false para silenciar.",
                }
            },
            "required": ["enabled"],
        },
    },
]


def validate_action(name: str, args: dict[str, Any] | None) -> dict[str, Any] | None:
    """Valida y normaliza una llamada de herramienta en un contrato seguro para el frontend."""
    args = args or {}
    if name == "set_theme":
        theme = str(args.get("theme", "")).lower().strip()
        if theme in {"light", "dark"}:
            return {"type": "set_theme", "payload": {"theme": theme}}
    elif name == "set_language":
        language = str(args.get("language", "")).lower().strip()
        if language in {"es", "en"}:
            return {"type": "set_language", "payload": {"language": language}}
    elif name == "navigate_to":
        route = str(args.get("route", "")).strip()
        if route in ALLOWED_ROUTES:
            return {"type": "navigate_to", "payload": {"route": route}}
    elif name == "set_tts":
        enabled = args.get("enabled")
        if isinstance(enabled, bool):
            return {"type": "set_tts", "payload": {"enabled": enabled}}
    return None


def detect_local_actions(question: str) -> list[dict[str, Any]]:
    """Respaldo determinístico para órdenes directas cuando Gemini no está activo."""
    q = question.lower().strip()
    actions: list[dict[str, Any]] = []

    if re.search(r"\b(modo|tema)\s+oscuro\b|\bdark\s*mode\b|\bdark\s+theme\b", q):
        actions.append({"type": "set_theme", "payload": {"theme": "dark"}})
    elif re.search(r"\b(modo|tema)\s+claro\b|\blight\s*mode\b|\blight\s+theme\b", q):
        actions.append({"type": "set_theme", "payload": {"theme": "light"}})

    if re.search(
        r"\b(cambia|cambiar|pon|poner|pasa|pasar|switch|change|set|use|usa)\b.*\b(ingl[eé]s|english)\b"
        r"|^(ingl[eé]s|english)$",
        q,
    ):
        actions.append({"type": "set_language", "payload": {"language": "en"}})
    elif re.search(
        r"\b(cambia|cambiar|pon|poner|pasa|pasar|switch|change|set|use|usa)\b.*\b(espa[ñn]ol|spanish)\b"
        r"|^(espa[ñn]ol|spanish)$",
        q,
    ):
        actions.append({"type": "set_language", "payload": {"language": "es"}})

    if re.search(r"\b(activa|activar|enciende|encender|enable|turn\s+on)\b.*\b(voz|lectura|tts|audio)\b", q):
        actions.append({"type": "set_tts", "payload": {"enabled": True}})
    elif re.search(r"\b(desactiva|desactivar|silencia|silenciar|apaga|apagar|disable|mute|turn\s+off)\b.*\b(voz|lectura|tts|audio)\b", q):
        actions.append({"type": "set_tts", "payload": {"enabled": False}})

    nav_patterns = [
        (r"\b(dashboard|inicio|panel)\b", "/"),
        (r"\b(pacientes|patients)\b", "/patients"),
        (r"\b(predicci[oó]n|prediction|predecir)\b", "/prediction"),
        (r"\b(territorio|geograf[ií]a|mapa|geography)\b", "/geography"),
        (r"\b(datasets?|conjuntos?\s+de\s+datos)\b", "/datasets"),
        (r"\b(modelos?|models?)\b", "/models"),
        (r"\b(asistente|assistant)\b", "/assistant"),
        (r"\b(reportes?|informes?|reports?)\b", "/reports"),
        (r"\b(auditor[ií]a|audit)\b", "/audit"),
        (r"\b(usuarios?|users?)\b", "/users"),
        (r"\b(documentaci[oó]n|docs|documentation)\b", "/docs"),
    ]
    if re.search(r"\b(ir\s+a|ve\s+a|abre|abrir|muestra|mostrar|navega|navegar|go\s+to|open|show)\b", q):
        for pattern, route in nav_patterns:
            if re.search(pattern, q):
                actions.append({"type": "navigate_to", "payload": {"route": route}})
                break

    return actions


def build_action_confirmation(actions: list[dict[str, Any]], lang: str) -> tuple[str, str]:
    """Genera un mensaje breve de confirmación y devuelve el idioma efectivo resultante."""
    effective_lang = lang
    for action in actions:
        if action["type"] == "set_language":
            effective_lang = action["payload"]["language"]

    english = effective_lang == "en"
    parts: list[str] = []
    for action in actions:
        kind = action["type"]
        payload = action["payload"]
        if kind == "set_theme":
            if payload["theme"] == "dark":
                parts.append("Dark mode enabled." if english else "Modo oscuro activado.")
            else:
                parts.append("Light mode enabled." if english else "Modo claro activado.")
        elif kind == "set_language":
            if payload["language"] == "en":
                parts.append("Language switched to English.")
            else:
                parts.append("Idioma cambiado a español.")
        elif kind == "navigate_to":
            route = payload["route"]
            label = ROUTE_LABELS[effective_lang].get(route, route)
            parts.append(f"Opening {label}." if english else f"Abriendo {label}.")
        elif kind == "set_tts":
            if payload["enabled"]:
                parts.append("Read aloud enabled." if english else "Lectura en voz alta activada.")
            else:
                parts.append("Read aloud muted." if english else "Lectura en voz alta desactivada.")

    return " ".join(parts), effective_lang


def query_gemini(
    question: str,
    chunks: list[dict[str, Any]],
    context: dict[str, Any],
    lang: str,
) -> tuple[str | None, list[dict[str, Any]]]:
    """Consulta la API de Gemini con Function Calling para comandos UI y contexto RAG."""
    if settings.llm_provider != "gemini" or not settings.gemini_api_key:
        return None, []

    context_text = "\n\n".join(
        f"[{i + 1}] {c['title']} ({c['source']}): {c['text']}" for i, c in enumerate(chunks)
    )
    active = context.get("active")
    platform_summary = (
        f"Active model: {active['name']} ({active['algorithm']}, AUC={active['auc']}, F1={active['f1']}). "
        if active
        else "No active model. "
    ) + (
        f"Trained models: {context.get('models_ready', 0)}, "
        f"active patients: {context.get('patients', 0)}, "
        f"predictions: {context.get('predictions', 0)}."
    )

    if lang == "en":
        system = (
            "You are the CARDIOAI voice and text assistant. "
            "1) If the user gives a UI command (e.g. dark/light mode, switch language, navigate to a module, "
            "enable/disable read aloud), call the matching function tool(s) immediately. "
            "2) If the user asks a question about methodology, documents, or platform metrics, answer ONLY "
            "using the provided context and platform summary. Cite sources as [1], [2]. Do not invent figures, "
            "do not diagnose, and do not recommend treatments or medications. Maximum 180 words. Answer in English."
        )
    else:
        system = (
            "Eres el asistente por voz y texto de CARDIOAI. "
            "1) Si el usuario da una orden de interfaz (p. ej. modo oscuro/claro, cambiar idioma, ir a un módulo, "
            "activar/desactivar lectura en voz alta), llama de inmediato a la(s) herramienta(s) correspondiente(s). "
            "2) Si el usuario hace una pregunta sobre metodología, documentos o métricas de la plataforma, "
            "responde SOLO con el contexto y resumen proporcionados. Cita las fuentes como [1], [2]. "
            "No inventes cifras, no diagnostiques ni recomiendes tratamientos o medicamentos. "
            "Máximo 180 palabras. Responde en español."
        )

    user_prompt = (
        f"Resumen de plataforma / Platform summary:\n{platform_summary}\n\n"
        f"Contexto documental / Documentary context:\n{context_text or 'Sin fragmentos recuperados.'}\n\n"
        f"Entrada del usuario / User input: {question}"
    )

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.gemini_model}:generateContent"
    payload = {
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "tools": [{"functionDeclarations": UI_FUNCTION_DECLARATIONS}],
        "generationConfig": {"temperature": 0.1},
    }

    try:
        response = httpx.post(
            url,
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": settings.gemini_api_key,
            },
            json=payload,
            timeout=25,
        )
        response.raise_for_status()
        data = response.json()
    except Exception:
        return None, []

    candidates = data.get("candidates") or []
    if not candidates:
        return None, []

    parts = candidates[0].get("content", {}).get("parts") or []
    actions: list[dict[str, Any]] = []
    texts: list[str] = []
    for part in parts:
        fc = part.get("functionCall")
        if isinstance(fc, dict):
            action = validate_action(fc.get("name", ""), fc.get("args"))
            if action:
                actions.append(action)
        elif isinstance(part.get("text"), str) and part["text"].strip():
            texts.append(part["text"].strip())

    return ("\n".join(texts) if texts else None), actions
