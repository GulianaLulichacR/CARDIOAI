import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";
import clsx from "clsx";
import { Bot, Mic, MicOff, Send, Volume2, VolumeX, X } from "lucide-react";
import { useI18n, usePageMessages } from "../i18n/I18nContext";
import { useAssistantChat, type UIAction } from "../lib/useAssistantChat";
import { Spinner } from "./ui";

const M = {
  es: {
    open: "Abrir asistente por voz y texto",
    title: "Asistente CARDIOAI",
    subtitle: "Comandos UI y consultas",
    initial:
      "Hola. Puedes escribir o dictar órdenes como «Modo oscuro», «Cambia a inglés», «Ir a predicción» o hacer preguntas sobre CARDIOAI.",
    placeholder: "Escribe o dicta una orden o pregunta…",
    listening: "Escuchando… habla ahora",
    error: "No se pudo procesar la solicitud.",
    quickCommands: ["Modo oscuro", "Cambia a inglés", "Ir a predicción"],
    ttsOn: "Lectura en voz alta activa",
    ttsOff: "Activar lectura en voz alta",
    mic: "Dictar por voz",
    micStop: "Detener dictado",
    noSpeech: "No se detectó voz. Intenta de nuevo y habla después de iniciar el dictado.",
    send: "Enviar",
  },
  en: {
    open: "Open voice and text assistant",
    title: "CARDIOAI Assistant",
    subtitle: "UI commands and Q&A",
    initial:
      "Hi. You can type or dictate commands like “Dark mode”, “Switch to Spanish”, “Go to prediction”, or ask questions about CARDIOAI.",
    placeholder: "Type or dictate a command or question…",
    listening: "Listening… speak now",
    error: "Could not process the request.",
    quickCommands: ["Dark mode", "Switch to Spanish", "Go to prediction"],
    ttsOn: "Read aloud enabled",
    ttsOff: "Enable read aloud",
    mic: "Dictate by voice",
    micStop: "Stop dictation",
    noSpeech: "No speech detected. Try again and speak after starting dictation.",
    send: "Send",
  },
};

export function formatActionTag(action: UIAction, lang: "es" | "en"): string {
  if (action.type === "set_theme") {
    const dark = action.payload.theme === "dark";
    return lang === "en" ? (dark ? "Theme: Dark" : "Theme: Light") : dark ? "Tema: Oscuro" : "Tema: Claro";
  }
  if (action.type === "set_language") {
    const target = String(action.payload.language ?? "").toUpperCase();
    return lang === "en" ? `Language: ${target}` : `Idioma: ${target}`;
  }
  if (action.type === "navigate_to") {
    return lang === "en" ? `Route: ${action.payload.route}` : `Ruta: ${action.payload.route}`;
  }
  if (action.type === "set_tts") {
    const on = Boolean(action.payload.enabled);
    return lang === "en" ? (on ? "Voice: On" : "Voice: Off") : on ? "Voz: Activa" : "Voz: Silenciada";
  }
  return action.type;
}

export default function ChatWidget() {
  const { lang } = useI18n();
  const tx = usePageMessages(M);
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const chat = useAssistantChat({
    initialGreeting: tx.initial,
    errorMessage: tx.error,
    loadSuggestions: false,
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [chat.messages, chat.busy, open]);

  // En la página dedicada /assistant ya existe la vista completa.
  if (location.pathname === "/assistant") return null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    chat.ask(chat.question);
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <div className="flex h-[460px] w-[350px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 bg-navy-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-500/20 text-accent-300">
                <Bot className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold leading-tight">{tx.title}</p>
                <p className="text-[11px] text-navy-300">{tx.subtitle}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {chat.tts.supported && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !chat.autoSpeak;
                    chat.setAutoSpeak(next);
                    if (!next) chat.tts.cancel();
                  }}
                  className="rounded-lg p-1.5 text-navy-200 hover:bg-white/10 hover:text-white"
                  title={chat.autoSpeak ? tx.ttsOn : tx.ttsOff}
                  aria-label={chat.autoSpeak ? tx.ttsOn : tx.ttsOff}
                >
                  {chat.autoSpeak ? <Volume2 className="h-4 w-4 text-accent-300" /> : <VolumeX className="h-4 w-4" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-navy-200 hover:bg-white/10 hover:text-white"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50/60 p-3 text-xs">
            {chat.messages.map((msg, idx) => (
              <div
                key={idx}
                className={clsx("flex flex-col gap-1", msg.role === "user" ? "items-end" : "items-start")}
              >
                <div
                  className={clsx(
                    "max-w-[85%] rounded-2xl px-3 py-2 leading-relaxed",
                    msg.role === "user"
                      ? "bg-navy-900 text-white"
                      : "border border-slate-200 bg-surface text-ink"
                  )}
                >
                  {msg.content}
                </div>
                {msg.actions && msg.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {msg.actions.map((act, aIdx) => (
                      <span
                        key={aIdx}
                        className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                      >
                        {formatActionTag(act, lang)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {chat.busy && (
              <div className="flex items-center gap-2 text-slate-500">
                <Spinner className="h-3.5 w-3.5" />
                <span>…</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 border-t border-slate-200 bg-surface px-3 py-2">
            {tx.quickCommands.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => chat.ask(cmd, "text")}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:border-accent-400 hover:text-ink"
              >
                {cmd}
              </button>
            ))}
          </div>

          {chat.voice.error && (
            <p className="border-t border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-800">
              {chat.voice.error === "no-speech"
                ? tx.noSpeech
                : chat.voice.error === "not-allowed" || chat.voice.error === "service-not-allowed"
                ? lang === "en"
                  ? "Microphone permission denied. Allow mic access in your browser."
                  : "Permiso de micrófono denegado. Habilita el micrófono en tu navegador."
                : chat.voice.error === "audio-capture"
                  ? lang === "en"
                    ? "No microphone detected."
                    : "No se detectó ningún micrófono."
                  : lang === "en"
                    ? `Voice dictation unavailable (${chat.voice.error}). Try Chrome or Edge.`
                    : `Dictado por voz no disponible (${chat.voice.error}). Usa Chrome o Edge.`}
            </p>
          )}

          <form onSubmit={submit} className="flex items-center gap-1.5 border-t border-slate-200 bg-surface p-2.5">
            {chat.voice.supported && (
              <button
                type="button"
                onClick={chat.toggleMic}
                className={clsx(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition",
                  chat.voice.listening
                    ? "animate-pulse bg-rose-500 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                )}
                title={chat.voice.listening ? tx.micStop : tx.mic}
                aria-label={chat.voice.listening ? tx.micStop : tx.mic}
              >
                {chat.voice.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}
            <input
              type="text"
              value={chat.voice.listening && chat.voice.interim ? chat.voice.interim : chat.question}
              onChange={(e) => chat.setQuestion(e.target.value)}
              placeholder={chat.voice.listening ? tx.listening : tx.placeholder}
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-ink outline-none focus:border-accent-500"
            />
            <button
              type="submit"
              disabled={chat.busy || chat.question.trim().length < 3}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-white transition hover:bg-navy-800 disabled:opacity-40"
              aria-label={tx.send}
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-13 w-13 items-center justify-center rounded-full bg-navy-900 p-3.5 text-white shadow-lg ring-2 ring-accent-400/40 transition hover:scale-105 hover:bg-navy-800"
        title={tx.open}
        aria-label={tx.open}
      >
        <Bot className="h-6 w-6" />
      </button>
    </div>
  );
}
