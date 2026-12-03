import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { setFormatLocale } from "../lib/format";

export type Lang = "es" | "en";

const STORAGE_KEY = "cardioai.lang";

type Dictionary = Record<string, string>;

const ES: Dictionary = {
  "nav.group.analytics": "Analítica",
  "nav.group.data": "Ciencia de datos",
  "nav.group.governance": "Gobernanza",
  "nav.dashboard": "Dashboard",
  "nav.patients": "Pacientes",
  "nav.prediction": "Predicción",
  "nav.geography": "Territorio",
  "nav.datasets": "Datasets",
  "nav.models": "Modelos",
  "nav.assistant": "Asistente",
  "nav.reports": "Reportes",
  "nav.audit": "Auditoría",
  "nav.users": "Usuarios",
  "nav.docs": "Documentación",

  "brand.tagline": "Riesgo explicable",
  "layout.demo": "Cohorte generada para demostración; también se admite Framingham observado. No es dispositivo médico.",
  "layout.online": "Sistema operativo",
  "layout.env": "Entorno demo",
  "layout.alerts": "Alertas",
  "layout.alerts.none": "Sin alertas.",
  "layout.alerts.markAll": "Marcar leídas",
  "layout.logout": "Cerrar sesión",
  "layout.openMenu": "Abrir menú",
  "layout.closeMenu": "Cerrar menú",
  "layout.footer":
    "CARDIOAI · Investigación con cohortes de demostración y observadas · No usar para diagnóstico ni decisiones clínicas",

  "common.loading": "Cargando información…",
  "common.retry": "Reintentar",
  "common.close": "Cerrar",
  "common.previous": "Anterior",
  "common.next": "Siguiente",
  "common.of": "de",
  "common.all": "Todos",
  "common.none": "—",
  "common.save": "Guardar",
  "common.cancel": "Cancelar",
  "common.search": "Buscar",
  "common.refresh": "Actualizar",
  "common.download": "Descargar",
  "common.export": "Exportar",
  "common.delete": "Eliminar",
  "common.edit": "Editar",
  "common.create": "Crear",
  "common.apply": "Aplicar",
  "common.filters": "Filtros",
  "common.period": "Periodo",
  "common.result": "Resultado",
  "common.module": "Módulo",
  "common.user": "Usuario",
  "common.email": "Correo electrónico",
  "common.password": "Contraseña",
  "common.date": "Fecha",
  "common.status": "Estado",
  "common.actions": "Acciones",
  "common.details": "Detalle",
  "common.yes": "Sí",
  "common.no": "No",
  "common.success": "Éxito",
  "common.error": "Error",
  "common.select": "Seleccione…",
  "common.optional": "opcional",
  "common.demoNotice":
    "CARDIOAI incluye una cohorte generada para demostración y admite Framingham observado. El origen de las métricas depende del dataset usado por el modelo; no constituyen evidencia clínica.",

  "theme.light": "Modo claro",
  "theme.dark": "Modo oscuro",
  "theme.toggle": "Cambiar tema",
  "lang.spanish": "Español",
  "lang.english": "English",
  "lang.toggle": "Cambiar idioma",

  "risk.low": "Bajo",
  "risk.moderate": "Moderado",
  "risk.high": "Alto",
  "severity.info": "Info",
  "severity.warning": "Advertencia",
  "severity.critical": "Crítica",

  "forbidden.title": "Acceso restringido",
  "forbidden.message":
    "Su rol no tiene permisos para este módulo. Si necesita acceso, solicítelo a un administrador de la plataforma.",

  "voice.start": "Dictar pregunta",
  "voice.stop": "Detener dictado",
  "voice.speaking": "Reproduciendo respuesta",
  "voice.read": "Leer en voz alta",
  "voice.stopReading": "Detener lectura",
  "voice.unsupported": "El navegador no admite reconocimiento de voz.",
  "voice.notSupported": "La síntesis de voz no está disponible en este navegador.",
  "voice.listening": "Escuchando…",
  "voice.transcript": "Transcripción",
};

const EN: Dictionary = {
  "nav.group.analytics": "Analytics",
  "nav.group.data": "Data science",
  "nav.group.governance": "Governance",
  "nav.dashboard": "Dashboard",
  "nav.patients": "Patients",
  "nav.prediction": "Prediction",
  "nav.geography": "Geography",
  "nav.datasets": "Datasets",
  "nav.models": "Models",
  "nav.assistant": "Assistant",
  "nav.reports": "Reports",
  "nav.audit": "Audit log",
  "nav.users": "Users",
  "nav.docs": "Documentation",

  "brand.tagline": "Explainable risk",
  "layout.demo": "Demo-generated cohort; observed Framingham is also supported. Not a medical device.",
  "layout.online": "System operational",
  "layout.env": "Demo environment",
  "layout.alerts": "Alerts",
  "layout.alerts.none": "No alerts.",
  "layout.alerts.markAll": "Mark all read",
  "layout.logout": "Sign out",
  "layout.openMenu": "Open menu",
  "layout.closeMenu": "Close menu",
  "layout.footer":
    "CARDIOAI · Research with demonstration and observed cohorts · Not for diagnosis or clinical decisions",

  "common.loading": "Loading information…",
  "common.retry": "Retry",
  "common.close": "Close",
  "common.previous": "Previous",
  "common.next": "Next",
  "common.of": "of",
  "common.all": "All",
  "common.none": "—",
  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.search": "Search",
  "common.refresh": "Refresh",
  "common.download": "Download",
  "common.export": "Export",
  "common.delete": "Delete",
  "common.edit": "Edit",
  "common.create": "Create",
  "common.apply": "Apply",
  "common.filters": "Filters",
  "common.period": "Period",
  "common.result": "Result",
  "common.module": "Module",
  "common.user": "User",
  "common.email": "Email",
  "common.password": "Password",
  "common.date": "Date",
  "common.status": "Status",
  "common.actions": "Actions",
  "common.details": "Details",
  "common.yes": "Yes",
  "common.no": "No",
  "common.success": "Success",
  "common.error": "Error",
  "common.select": "Select…",
  "common.optional": "optional",
  "common.demoNotice":
    "CARDIOAI includes a demo-generated cohort and supports observed Framingham data. Metric provenance depends on the dataset used by each model; metrics are not clinical evidence.",

  "theme.light": "Light mode",
  "theme.dark": "Dark mode",
  "theme.toggle": "Toggle theme",
  "lang.spanish": "Español",
  "lang.english": "English",
  "lang.toggle": "Change language",

  "risk.low": "Low",
  "risk.moderate": "Moderate",
  "risk.high": "High",
  "severity.info": "Info",
  "severity.warning": "Warning",
  "severity.critical": "Critical",

  "forbidden.title": "Restricted access",
  "forbidden.message":
    "Your role does not have permission for this module. If you need access, request it from a platform administrator.",

  "voice.start": "Dictate question",
  "voice.stop": "Stop dictation",
  "voice.speaking": "Reading answer aloud",
  "voice.read": "Read aloud",
  "voice.stopReading": "Stop reading",
  "voice.unsupported": "This browser does not support speech recognition.",
  "voice.notSupported": "Speech synthesis is not available in this browser.",
  "voice.listening": "Listening…",
  "voice.transcript": "Transcript",
};

const DICTIONARIES: Record<Lang, Dictionary> = { es: ES, en: EN };

export interface I18nContextValue {
  lang: Lang;
  locale: string;
  speechLocale: string;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function initialLang(): Lang {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "es" || stored === "en") return stored;
    if (navigator.language?.toLowerCase().startsWith("en")) return "en";
  } catch {
    /* almacenamiento no disponible */
  }
  return "es";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  // Se aplica durante el render para que los formateadores (fechas, números,
  // etiquetas de riesgo y rol) usen el idioma nuevo en el mismo render.
  setFormatLocale(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* almacenamiento no disponible */
    }
  }, [lang]);

  const setLang = useCallback((value: Lang) => setLangState(value), []);
  const toggleLang = useCallback(
    () => setLangState((current) => (current === "es" ? "en" : "es")),
    []
  );

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const template = DICTIONARIES[lang][key] ?? DICTIONARIES.es[key] ?? key;
      if (!vars) return template;
      return template.replace(/\{(\w+)\}/g, (match, name) =>
        name in vars ? String(vars[name]) : match
      );
    },
    [lang]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      locale: lang === "en" ? "en-US" : "es-CO",
      speechLocale: lang === "en" ? "en-US" : "es-ES",
      setLang,
      toggleLang,
      t,
    }),
    [lang, setLang, toggleLang, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n debe usarse dentro de I18nProvider");
  return context;
}

/** Devuelve el valor del idioma actual a partir de un diccionario local de página. */
export function usePageMessages<T>(messages: Record<Lang, T>): T {
  const { lang } = useI18n();
  return messages[lang];
}
