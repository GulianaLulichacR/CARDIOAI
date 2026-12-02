import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  BookOpen,
  Bot,
  ExternalLink,
  Info,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  Sparkles,
  Speaker,
  Square,
  UserRound,
  Volume2,
} from "lucide-react";
import { api } from "../lib/api";
import { useI18n, usePageMessages } from "../i18n/I18nContext";
import { useSpeechRecognition, useSpeechSynthesis } from "../lib/useVoice";
import { Badge, DemoNotice, PageHeader, Spinner } from "../components/ui";

interface Source {
  title: string;
  source: string;
  url: string | null;
  year: number | null;
}

interface Answer {
  answer: string;
  sources: Source[];
  grounded: boolean;
  mode: string;
  disclaimer: string;
  language?: string;
  suggested?: string[];
}

interface Message {
  role: "user" | "assistant";
  content: string;
  meta?: Answer;
}

interface DocumentItem {
  id: number;
  title: string;
  source: string;
  url: string | null;
  year: number | null;
  tags: string[];
}

const M = {
  es: {
    eyebrow: "Conocimiento",
    title: "Asistente documental",
    description:
      "Recuperación aumentada sobre una base documental verificable y las métricas de la plataforma. Modo extractivo por defecto, con citas y rechazo explícito de consejo clínico individual. Acepta preguntas escritas o dictadas por voz.",
    sourcesCount: "{n} fuentes",
    notice:
      "Las respuestas se basan en documentos citados y en métricas de demostración. No son diagnóstico ni recomendación clínica. Verifique la fuente original antes de citar cifras.",
    assistantName: "Asistente CARDIOAI",
    assistantSubtitle: "Voz y texto · citas verificables · sin consejo clínico",
    you: "Usted",
    assistant: "Asistente",
    grounded: "Con fuentes",
    notGrounded: "Sin evidencia suficiente",
    readAloud: "Leer en voz alta",
    stopReading: "Detener lectura",
    speaking: "Reproduciendo respuesta…",
    listening: "Escuchando… hable ahora",
    micStart: "Dictar pregunta",
    micStop: "Detener dictado",
    micUnsupported: "El navegador no admite reconocimiento de voz. Use la escritura.",
    micError: "No se pudo iniciar el micrófono.",
    ttsToggle: "Leer respuestas en voz alta",
    ttsUnsupported: "La síntesis de voz no está disponible en este navegador.",
    placeholder: "Escriba o dicte su pregunta sobre metodología, métricas, factores de riesgo o limitaciones…",
    helper: "Enter para enviar · Shift+Enter para nueva línea · micrófono para dictar · máximo 800 caracteres",
    thinking: "Recuperando fragmentos y redactando respuesta…",
    error: "No se pudo obtener respuesta del asistente.",
    docsTitle: "Base documental",
    docsSubtitle: "Fuentes primarias y metodológicas incluidas.",
    openSource: "Abrir fuente",
    safeguards: "Salvaguardas",
    safeguardsItems: [
      "Rechaza solicitudes de dosis, tratamientos o diagnóstico individual.",
      "Responde solo con fragmentos recuperados o métricas registradas.",
      "Cita la fuente y advierte cuando no hay evidencia suficiente.",
      "Puede leer sus respuestas en voz alta y aceptar preguntas dictadas.",
      "No modifica el modelo predictivo ni genera predicciones.",
    ],
    info:
      "El modo por defecto es extractivo (TF-IDF + similitud coseno). Si se configura un proveedor LLM con credenciales, solo redacta sobre el contexto recuperado; el modelo predictivo nunca se sustituye.",
    initial:
      "Soy el asistente documental de CARDIOAI. Respondo con base en los documentos citados y en las métricas registradas en la plataforma. No emito diagnósticos ni recomendaciones de tratamiento. Puede escribir su pregunta o dictarla con el micrófono.",
  },
  en: {
    eyebrow: "Knowledge",
    title: "Documentary assistant",
    description:
      "Retrieval-augmented answers over a verifiable documentary base and the platform metrics. Extractive mode by default, with citations and explicit refusal of individual clinical advice. Accepts written or dictated questions.",
    sourcesCount: "{n} sources",
    notice:
      "Answers are based on cited documents and demonstration metrics. They are not a diagnosis or clinical recommendation. Verify the original source before quoting figures.",
    assistantName: "CARDIOAI assistant",
    assistantSubtitle: "Voice and text · verifiable citations · no clinical advice",
    you: "You",
    assistant: "Assistant",
    grounded: "With sources",
    notGrounded: "Insufficient evidence",
    readAloud: "Read aloud",
    stopReading: "Stop reading",
    speaking: "Reading answer aloud…",
    listening: "Listening… speak now",
    micStart: "Dictate question",
    micStop: "Stop dictation",
    micUnsupported: "This browser does not support speech recognition. Please type instead.",
    micError: "The microphone could not be started.",
    ttsToggle: "Read answers aloud",
    ttsUnsupported: "Speech synthesis is not available in this browser.",
    placeholder: "Type or dictate your question about methodology, metrics, risk factors or limitations…",
    helper: "Enter to send · Shift+Enter for a new line · microphone to dictate · 800 characters max",
    thinking: "Retrieving passages and drafting the answer…",
    error: "The assistant could not answer.",
    docsTitle: "Documentary base",
    docsSubtitle: "Included primary and methodological sources.",
    openSource: "Open source",
    safeguards: "Safeguards",
    safeguardsItems: [
      "Refuses requests for doses, treatments or individual diagnosis.",
      "Answers only with retrieved passages or recorded metrics.",
      "Cites the source and warns when there is insufficient evidence.",
      "Can read answers aloud and accept dictated questions.",
      "Does not modify the predictive model or generate predictions.",
    ],
    info:
      "The default mode is extractive (TF-IDF + cosine similarity). If an LLM provider with credentials is configured, it only writes over the retrieved context; the predictive model is never replaced.",
    initial:
      "I am the CARDIOAI documentary assistant. I answer from the cited documents and the metrics recorded in the platform. I do not issue diagnoses or treatment recommendations. You can type your question or dictate it with the microphone.",
  },
};

const TTS_KEY = "cardioai.tts";

export default function AssistantPage() {
  const { lang, speechLocale } = useI18n();
  const tx = usePageMessages(M);
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", content: tx.initial }]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [autoSpeak, setAutoSpeak] = useState(() => {
    try {
      return localStorage.getItem(TTS_KEY) === "1";
    } catch {
      return false;
    }
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const tts = useSpeechSynthesis();

  const voice = useSpeechRecognition(speechLocale, (text) => {
    setQuestion("");
    ask(text, "voice");
  });

  useEffect(() => {
    if (messages.length === 1) {
      setMessages([{ role: "assistant", content: tx.initial }]);
    }
    // Solo se reinicia el saludo cuando cambia el idioma.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  useEffect(() => {
    api
      .get<DocumentItem[]>("/assistant/documents")
      .then(setDocuments)
      .catch(() => undefined);
    api
      .get<{ suggestions: string[] }>(`/assistant/suggestions?lang=${lang}`)
      .then((data) => setSuggestions(data.suggestions))
      .catch(() => undefined);
  }, [lang]);

  useEffect(() => {
    try {
      localStorage.setItem(TTS_KEY, autoSpeak ? "1" : "0");
    } catch {
      /* almacenamiento no disponible */
    }
  }, [autoSpeak]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  async function ask(text: string, channel: "text" | "voice" = "text") {
    const trimmed = text.trim();
    if (trimmed.length < 3 || busy) return;
    setMessages((current) => [...current, { role: "user", content: trimmed }]);
    setQuestion("");
    setBusy(true);
    try {
      const answer = await api.post<Answer>("/assistant/query", {
        question: trimmed,
        language: lang,
        channel,
      });
      setMessages((current) => [...current, { role: "assistant", content: answer.answer, meta: answer }]);
      if (answer.suggested?.length) setSuggestions(answer.suggested);
      if (autoSpeak && tts.supported) tts.speak(answer.answer, speechLocale);
    } catch (err) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: err instanceof Error ? err.message : tx.error,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    ask(question);
  };

  const toggleMic = () => {
    if (voice.listening) voice.stop();
    else voice.start();
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={tx.eyebrow}
        title={tx.title}
        description={tx.description}
        actions={
          <Badge tone="info">
            <BookOpen className="h-3 w-3" /> {tx.sourcesCount.replace("{n}", String(documents.length))}
          </Badge>
        }
      />

      <DemoNotice>{tx.notice}</DemoNotice>

      <div className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
        <section className="card flex h-[680px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-5 py-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-50 text-accent-700">
              <Bot className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-ink">{tx.assistantName}</p>
              <p className="text-[11px] text-slate-500">{tx.assistantSubtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (tts.speaking) tts.cancel();
                setAutoSpeak((value) => !value);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                autoSpeak
                  ? "border-accent-300 bg-accent-50 text-accent-700"
                  : "border-slate-200 bg-surface text-slate-500 hover:bg-slate-50"
              }`}
              title={tts.supported ? tx.ttsToggle : tx.ttsUnsupported}
              disabled={!tts.supported}
            >
              <Volume2 className="h-3.5 w-3.5" />
              {tx.ttsToggle}
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto bg-slate-50/50 px-4 py-4">
            {messages.map((message, index) => (
              <div key={index} className={message.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={
                    message.role === "user"
                      ? "max-w-[85%] rounded-2xl rounded-br-sm bg-navy-900 px-4 py-2.5 text-sm leading-relaxed text-white"
                      : "max-w-[92%] rounded-2xl rounded-bl-sm border border-slate-200 bg-surface px-4 py-3 text-sm leading-relaxed text-slate-700 shadow-sm"
                  }
                >
                  <div className="mb-1 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide opacity-70">
                    {message.role === "user" ? <UserRound className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
                    {message.role === "user" ? tx.you : tx.assistant}
                  </div>
                  <p className="whitespace-pre-wrap">{message.content}</p>
                  {message.meta && (
                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={message.meta.grounded ? "success" : "warning"}>
                          {message.meta.grounded ? tx.grounded : tx.notGrounded}
                        </Badge>
                        <Badge tone="neutral">{message.meta.mode}</Badge>
                        {tts.supported && (
                          <button
                            type="button"
                            onClick={() =>
                              tts.speaking
                                ? tts.cancel()
                                : tts.speak(message.content, speechLocale)
                            }
                            className="ml-auto inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-500 hover:border-accent-300 hover:text-accent-700"
                          >
                            {tts.speaking ? <Square className="h-3 w-3" /> : <Speaker className="h-3 w-3" />}
                            {tts.speaking ? tx.stopReading : tx.readAloud}
                          </button>
                        )}
                      </div>
                      {message.meta.sources.length > 0 && (
                        <div className="space-y-1">
                          {message.meta.sources.map((source, sourceIndex) => (
                            <div key={`${source.title}-${sourceIndex}`} className="flex items-start gap-1.5 text-[11px] text-slate-500">
                              <span className="font-bold text-accent-700">[{sourceIndex + 1}]</span>
                              <span>
                                {source.url ? (
                                  <a href={source.url} target="_blank" rel="noreferrer" className="font-medium text-accent-700 hover:underline">
                                    {source.title} <ExternalLink className="inline h-2.5 w-2.5" />
                                  </a>
                                ) : (
                                  <span className="font-medium">{source.title}</span>
                                )}
                                {" — "}
                                {source.source}
                                {source.year ? ` (${source.year})` : ""}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="text-[10px] leading-snug text-slate-400">{message.meta.disclaimer}</p>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {voice.interim && (
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-dashed border-accent-300 bg-accent-50/60 px-4 py-2.5 text-sm italic text-accent-800">
                  {voice.interim}
                </div>
              </div>
            )}
            {busy && (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-surface px-4 py-3 text-sm text-slate-500">
                <Spinner className="h-4 w-4" />
                {tx.thinking}
              </div>
            )}
            {voice.listening && (
              <div className="flex items-center gap-2 rounded-xl border border-accent-300 bg-accent-50/70 px-4 py-2 text-xs font-semibold text-accent-800">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-500 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent-600" />
                </span>
                {tx.listening}
              </div>
            )}
            {tts.speaking && (
              <div className="flex items-center gap-2 text-[11px] font-semibold text-accent-700">
                <Volume2 className="h-3.5 w-3.5" /> {tx.speaking}
              </div>
            )}
            {voice.error && (
              <p className="text-[11px] font-medium text-amber-700">
                {voice.error === "unsupported" || !voice.supported ? tx.micUnsupported : tx.micError}
              </p>
            )}
          </div>

          <div className="border-t border-slate-100 bg-surface px-4 py-3">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {suggestions.slice(0, 3).map((item) => (
                <button
                  key={item}
                  onClick={() => ask(item)}
                  className="rounded-full border border-slate-200 px-2.5 py-1 text-[10px] font-medium text-slate-600 hover:border-accent-300 hover:bg-accent-50 hover:text-accent-700"
                >
                  {item}
                </button>
              ))}
            </div>
            <form onSubmit={submit} className="flex items-end gap-2">
              <textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder={tx.placeholder}
                className="input min-h-[44px] flex-1 resize-none"
                rows={2}
                maxLength={800}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    ask(question);
                  }
                }}
              />
              <button
                type="button"
                onClick={toggleMic}
                disabled={!voice.supported}
                className={`btn h-[44px] w-[44px] shrink-0 border ${
                  voice.listening
                    ? "border-red-300 bg-red-50 text-red-600"
                    : "border-slate-200 bg-surface text-slate-600 hover:bg-slate-50"
                }`}
                title={voice.listening ? tx.micStop : tx.micStart}
                aria-pressed={voice.listening}
              >
                {voice.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <button className="btn-accent h-[44px]" type="submit" disabled={busy || question.trim().length < 3}>
                <Send className="h-4 w-4" />
              </button>
            </form>
            <p className="mt-1 text-[10px] text-slate-400">{tx.helper}</p>
          </div>
        </section>

        <div className="space-y-4">
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="text-sm font-bold text-ink">{tx.docsTitle}</h2>
                <p className="text-xs text-slate-500">{tx.docsSubtitle}</p>
              </div>
            </div>
            <div className="max-h-[360px] divide-y divide-slate-50 overflow-y-auto">
              {documents.map((document) => (
                <div key={document.id} className="px-4 py-3">
                  <p className="text-xs font-semibold leading-snug text-ink">{document.title}</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    {document.source} {document.year ? `· ${document.year}` : ""}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    {document.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-500">
                        {tag}
                      </span>
                    ))}
                    {document.url && (
                      <a href={document.url} target="_blank" rel="noreferrer" className="ml-auto text-[10px] text-accent-700 hover:underline">
                        {tx.openSource}
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card p-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-bold text-ink">{tx.safeguards}</h2>
            </div>
            <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-slate-500">
              {tx.safeguardsItems.map((item) => (
                <li key={item}>• {item}</li>
              ))}
            </ul>
          </section>

          <div className="rounded-xl border border-slate-200 bg-surface p-3.5 text-[11px] leading-relaxed text-slate-500">
            <Info className="mr-1 inline h-3.5 w-3.5" />
            {tx.info}
          </div>
        </div>
      </div>
    </div>
  );
}
