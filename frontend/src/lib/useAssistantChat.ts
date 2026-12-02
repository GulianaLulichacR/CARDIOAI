import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTheme, type Theme } from "../context/ThemeContext";
import { useI18n, type Lang } from "../i18n/I18nContext";
import { api } from "./api";
import { useSpeechRecognition, useSpeechSynthesis } from "./useVoice";

export interface UIAction {
  type: "set_theme" | "set_language" | "navigate_to" | "set_tts";
  payload: Record<string, unknown>;
}

export interface AssistantSource {
  title: string;
  source: string;
  url: string | null;
  year: number | null;
}

export interface AssistantAnswer {
  answer: string;
  sources: AssistantSource[];
  grounded: boolean;
  mode: string;
  disclaimer: string;
  language?: string;
  effective_language?: Lang;
  actions?: UIAction[];
  suggested?: string[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  meta?: AssistantAnswer;
  actions?: UIAction[];
}

const TTS_KEY = "cardioai.tts";

const MODULE_BY_ROUTE: Record<string, string> = {
  "/": "dashboard",
  "/patients": "patients",
  "/prediction": "predictions",
  "/geography": "geo",
  "/datasets": "datasets",
  "/models": "models",
  "/assistant": "assistant",
  "/reports": "reports",
  "/audit": "audit",
  "/users": "users",
  "/docs": "docs",
};

interface UseAssistantChatOptions {
  initialGreeting: string;
  errorMessage: string;
  loadSuggestions?: boolean;
}

export function useAssistantChat({
  initialGreeting,
  errorMessage,
  loadSuggestions = true,
}: UseAssistantChatOptions) {
  const { lang, speechLocale, setLang } = useI18n();
  const { setTheme } = useTheme();
  const { can } = useAuth();
  const navigate = useNavigate();

  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: initialGreeting },
  ]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [autoSpeak, setAutoSpeak] = useState(() => {
    try {
      return localStorage.getItem(TTS_KEY) === "1";
    } catch {
      return false;
    }
  });

  const tts = useSpeechSynthesis();

  useEffect(() => {
    if (messages.length === 1 && messages[0].role === "assistant") {
      setMessages([{ role: "assistant", content: initialGreeting }]);
    }
    // Solo reinicia el saludo inicial cuando cambia el idioma.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, initialGreeting]);

  useEffect(() => {
    if (!loadSuggestions) return;
    api
      .get<{ suggestions: string[] }>(`/assistant/suggestions?lang=${lang}`)
      .then((data) => setSuggestions(data.suggestions))
      .catch(() => undefined);
  }, [lang, loadSuggestions]);

  useEffect(() => {
    try {
      localStorage.setItem(TTS_KEY, autoSpeak ? "1" : "0");
    } catch {
      /* almacenamiento no disponible */
    }
  }, [autoSpeak]);

  const executeActions = useCallback(
    (actions: UIAction[]) => {
      let nextAutoSpeak = autoSpeak;
      for (const action of actions) {
        if (action.type === "set_theme") {
          const theme = action.payload.theme;
          if (theme === "light" || theme === "dark") {
            setTheme(theme as Theme);
          }
        } else if (action.type === "set_language") {
          const targetLang = action.payload.language;
          if (targetLang === "es" || targetLang === "en") {
            setLang(targetLang);
          }
        } else if (action.type === "navigate_to") {
          const route = String(action.payload.route ?? "");
          const module = MODULE_BY_ROUTE[route];
          if (module && can(module, "read")) {
            navigate(route);
          }
        } else if (action.type === "set_tts") {
          const enabled = Boolean(action.payload.enabled);
          nextAutoSpeak = enabled;
          setAutoSpeak(enabled);
          if (!enabled) tts.cancel();
        }
      }
      return nextAutoSpeak;
    },
    [autoSpeak, can, navigate, setLang, setTheme, tts]
  );

  const ask = useCallback(
    async (text: string, channel: "text" | "voice" = "text") => {
      const trimmed = text.trim();
      if (trimmed.length < 3 || busy) return;
      setMessages((current) => [...current, { role: "user", content: trimmed }]);
      setQuestion("");
      setBusy(true);
      try {
        const answer = await api.post<AssistantAnswer>("/assistant/query", {
          question: trimmed,
          language: lang,
          channel,
        });
        const actions = answer.actions ?? [];
        const shouldSpeak = actions.length > 0 ? executeActions(actions) : autoSpeak;
        setMessages((current) => [
          ...current,
          { role: "assistant", content: answer.answer, meta: answer, actions },
        ]);
        if (answer.suggested?.length) setSuggestions(answer.suggested);

        const targetLocale =
          answer.effective_language === "en"
            ? "en-US"
            : answer.effective_language === "es"
              ? "es-ES"
              : speechLocale;
        if (shouldSpeak && tts.supported) {
          tts.speak(answer.answer, targetLocale);
        }
      } catch (err) {
        setMessages((current) => [
          ...current,
          {
            role: "assistant",
            content: err instanceof Error ? err.message : errorMessage,
          },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [autoSpeak, busy, errorMessage, executeActions, lang, speechLocale, tts]
  );

  const voice = useSpeechRecognition(speechLocale, (text) => {
    setQuestion("");
    ask(text, "voice");
  });

  const toggleMic = useCallback(() => {
    if (voice.listening) voice.stop();
    else voice.start();
  }, [voice]);

  return {
    messages,
    question,
    setQuestion,
    busy,
    suggestions,
    autoSpeak,
    setAutoSpeak,
    tts,
    voice,
    ask,
    toggleMic,
  };
}
