import { useCallback, useEffect, useState } from "react";
import { Download, Filter, Lock, RefreshCw, Search, ShieldCheck, Users, Volume2, Activity } from "lucide-react";
import { api, buildQuery, downloadFile } from "../lib/api";
import type { AuditEntry } from "../lib/types";
import { formatDateTime } from "../lib/format";
import { usePageMessages, useI18n } from "../i18n/I18nContext";
import { Badge, DemoNotice, ErrorBanner, PageHeader, PageLoading, Pagination } from "../components/ui";

interface Stats {
  days: number;
  total: number;
  unique_users: number;
  sessions: number;
  voice_queries: number;
  by_module: { module: string; count: number }[];
  by_result: { result: string; count: number }[];
  by_action: { action: string; count: number }[];
  by_user: { user: string; count: number }[];
  by_day: { date: string; count: number }[];
}

const MODULES = ["auth", "dashboard", "patients", "datasets", "models", "predictions", "geo", "reports", "audit", "users", "assistant", "alerts"];

const MODULE_LABELS: Record<string, { es: string; en: string }> = {
  auth: { es: "Autenticación", en: "Authentication" },
  dashboard: { es: "Dashboard", en: "Dashboard" },
  patients: { es: "Pacientes", en: "Patients" },
  datasets: { es: "Datasets", en: "Datasets" },
  models: { es: "Modelos", en: "Models" },
  predictions: { es: "Predicciones", en: "Predictions" },
  geo: { es: "Territorio", en: "Geography" },
  reports: { es: "Reportes", en: "Reports" },
  audit: { es: "Auditoría", en: "Audit" },
  users: { es: "Usuarios", en: "Users" },
  assistant: { es: "Asistente", en: "Assistant" },
  alerts: { es: "Alertas", en: "Alerts" },
};

const ACTION_LABELS: Record<string, { es: string; en: string }> = {
  login: { es: "Inicio de sesión", en: "Sign in" },
  login_fallido: { es: "Inicio fallido", en: "Failed sign in" },
  logout: { es: "Cierre de sesión", en: "Sign out" },
  cambio_password: { es: "Cambio de contraseña", en: "Password change" },
  navegacion_entrada: { es: "Ingreso a módulo", en: "Module entry" },
  navegacion_salida: { es: "Salida de módulo", en: "Module exit" },
  consulta_asistente: { es: "Consulta al asistente", en: "Assistant query" },
  consulta_voz: { es: "Consulta por voz", en: "Voice query" },
  cambio_tema: { es: "Cambio de tema", en: "Theme change" },
  cambio_idioma: { es: "Cambio de idioma", en: "Language change" },
  exportar_auditoria: { es: "Exportar bitácora", en: "Export audit log" },
  exportar_pacientes: { es: "Exportar pacientes", en: "Export patients" },
  crear_paciente: { es: "Crear paciente", en: "Create patient" },
  actualizar_paciente: { es: "Actualizar paciente", en: "Update patient" },
  eliminar_paciente: { es: "Eliminar paciente", en: "Delete patient" },
  subir_dataset: { es: "Cargar dataset", en: "Upload dataset" },
  eliminar_dataset: { es: "Eliminar dataset", en: "Delete dataset" },
  entrenar_modelo: { es: "Entrenar modelo", en: "Train model" },
  activar_modelo: { es: "Activar modelo", en: "Activate model" },
  predecir: { es: "Predicción individual", en: "Single prediction" },
  prediccion_lote: { es: "Predicción por lote", en: "Batch prediction" },
  generar_reporte: { es: "Generar reporte", en: "Generate report" },
  descargar_reporte: { es: "Descargar reporte", en: "Download report" },
  crear_alerta: { es: "Crear alerta", en: "Create alert" },
  crear_usuario: { es: "Crear usuario", en: "Create user" },
  actualizar_usuario: { es: "Actualizar usuario", en: "Update user" },
};

const M = {
  es: {
    eyebrow: "Gobernanza",
    title: "Bitácora de auditoría de uso",
    description:
      "Registro append-only de accesos, navegación, cambios, predicciones, consultas al asistente, uso de voz, preferencias y descargas. No existe endpoint para editar o eliminar entradas.",
    refresh: "Actualizar",
    export: "Exportar CSV",
    lockNote:
      "La bitácora es de solo inserción. Cada entrada incluye usuario, acción, módulo, entidad, resultado, IP y sesión. La exportación también queda auditada.",
    events: "Eventos ({days} días)",
    uniqueUsers: "Usuarios únicos",
    sessions: "Sesiones",
    voiceQueries: "Consultas por voz",
    topModule: "Módulo más activo",
    topAction: "Acción frecuente",
    topUser: "Usuario más activo",
    eventsLabel: "{n} eventos",
    recordsLabel: "{n} registros",
    daily: "Actividad diaria",
    search: "Buscar",
    searchPlaceholder: "Acción, detalle, usuario, entidad…",
    module: "Módulo",
    result: "Resultado",
    period: "Periodo",
    all: "Todos",
    allPeriod: "Todo",
    days7: "7 días",
    days30: "30 días",
    days90: "90 días",
    year: "1 año",
    success: "Éxito",
    error: "Error",
    apply: "Aplicar filtros",
    registered: "Eventos registrados",
    entries: "{n} entradas · orden descendente por fecha",
    appendOnly: "Append-only",
    loading: "Cargando bitácora…",
    noEvents: "No hay eventos con los filtros seleccionados.",
    date: "Fecha (UTC)",
    user: "Usuario",
    action: "Acción",
    entity: "Entidad",
    resultCol: "Resultado",
    detail: "Detalle",
    demoNotice:
      "La bitácora registra actividad de la plataforma, no evidencia clínica. CARDIOAI usa una cohorte generada para demostración y admite datasets observados; interprete cada acción según la procedencia del modelo y los datos.",
    errorLoad: "No se pudo cargar la bitácora.",
  },
  en: {
    eyebrow: "Governance",
    title: "System usage audit log",
    description:
      "Append-only record of sign-ins, navigation, changes, predictions, assistant queries, voice usage, preferences and downloads. No endpoint exists to edit or delete entries.",
    refresh: "Refresh",
    export: "Export CSV",
    lockNote:
      "The audit log is insert-only. Each entry includes user, action, module, entity, result, IP and session. Exporting is also audited.",
    events: "Events ({days} days)",
    uniqueUsers: "Unique users",
    sessions: "Sessions",
    voiceQueries: "Voice queries",
    topModule: "Most active module",
    topAction: "Frequent action",
    topUser: "Most active user",
    eventsLabel: "{n} events",
    recordsLabel: "{n} records",
    daily: "Daily activity",
    search: "Search",
    searchPlaceholder: "Action, detail, user, entity…",
    module: "Module",
    result: "Result",
    period: "Period",
    all: "All",
    allPeriod: "All time",
    days7: "7 days",
    days30: "30 days",
    days90: "90 days",
    year: "1 year",
    success: "Success",
    error: "Error",
    apply: "Apply filters",
    registered: "Recorded events",
    entries: "{n} entries · newest first",
    appendOnly: "Append-only",
    loading: "Loading audit log…",
    noEvents: "No events match the selected filters.",
    date: "Date (UTC)",
    user: "User",
    action: "Action",
    entity: "Entity",
    resultCol: "Result",
    detail: "Detail",
    demoNotice:
      "The audit log records platform activity, not clinical evidence. CARDIOAI uses a demo-generated cohort and supports observed datasets; interpret each action according to the model and data provenance.",
    errorLoad: "The audit log could not be loaded.",
  },
};

export default function AuditPage() {
  const tx = usePageMessages(M);
  const { lang } = useI18n();
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(50);
  const [q, setQ] = useState("");
  const [module, setModule] = useState("");
  const [result, setResult] = useState("");
  const [days, setDays] = useState<number | "">("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.get<{ items: AuditEntry[]; total: number }>(
        `/audit${buildQuery({ q, module, result, days, page, page_size: pageSize })}`
      );
      setItems(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : tx.errorLoad);
    } finally {
      setLoading(false);
    }
  }, [q, module, result, days, page, pageSize, tx.errorLoad]);

  const loadStats = useCallback(async () => {
    try {
      setStats(await api.get<Stats>("/audit/stats?days=30"));
    } catch {
      /* indicadores no bloqueantes */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const refresh = () => {
    load();
    loadStats();
  };

  const moduleLabel = (code: string) => MODULE_LABELS[code]?.[lang] ?? code;
  const actionLabel = (code: string) => ACTION_LABELS[code]?.[lang] ?? code;
  const topModule = stats ? [...stats.by_module].sort((a, b) => b.count - a.count)[0] : undefined;
  const topUser = stats?.by_user[0];
  const maxDay = stats ? Math.max(1, ...stats.by_day.map((d) => d.count)) : 1;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={tx.eyebrow}
        title={tx.title}
        description={tx.description}
        actions={
          <>
            <button className="btn-ghost" onClick={refresh}>
              <RefreshCw className="h-4 w-4" />
              {tx.refresh}
            </button>
            <button
              className="btn-ghost"
              onClick={() =>
                downloadFile(
                  `/audit/export.csv${buildQuery({ q, module, result, days })}`,
                  "bitacora_cardioai.csv"
                )
              }
            >
              <Download className="h-4 w-4" />
              {tx.export}
            </button>
          </>
        }
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-relaxed text-emerald-900">
        <Lock className="mt-0.5 h-4 w-4 shrink-0" />
        <p>{tx.lockNote}</p>
      </div>

      {stats && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {tx.events.replace("{days}", String(stats.days))}
              </p>
              <p className="mt-1 text-2xl font-bold text-ink">{stats.total}</p>
              <p className="text-[10px] text-slate-400">{tx.eventsLabel.replace("{n}", String(stats.total))}</p>
            </div>
            <div className="card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tx.uniqueUsers}</p>
              <p className="mt-1 flex items-center gap-2 text-2xl font-bold text-ink">
                <Users className="h-5 w-5 text-accent-600" /> {stats.unique_users}
              </p>
              <p className="text-[10px] text-slate-400">{tx.topUser}: {topUser?.user ?? "—"}</p>
            </div>
            <div className="card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tx.sessions}</p>
              <p className="mt-1 flex items-center gap-2 text-2xl font-bold text-ink">
                <Activity className="h-5 w-5 text-emerald-600" /> {stats.sessions}
              </p>
              <p className="text-[10px] text-slate-400">{tx.topModule}: {topModule ? moduleLabel(topModule.module) : "—"}</p>
            </div>
            <div className="card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tx.voiceQueries}</p>
              <p className="mt-1 flex items-center gap-2 text-2xl font-bold text-ink">
                <Volume2 className="h-5 w-5 text-accent-600" /> {stats.voice_queries}
              </p>
              <p className="text-[10px] text-slate-400">{tx.topAction}: {stats.by_action[0] ? actionLabel(stats.by_action[0].action) : "—"}</p>
            </div>
          </div>

          <div className="grid gap-3 lg:grid-cols-[1.4fr_0.6fr]">
            <section className="card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tx.daily}</p>
              <div className="mt-3 flex h-24 items-end gap-1 overflow-hidden">
                {stats.by_day.length === 0 && <p className="text-xs text-slate-400">{tx.noEvents}</p>}
                {stats.by_day.map((day) => (
                  <div
                    key={day.date}
                    className="group relative flex-1 rounded-t bg-accent-500/70 transition hover:bg-accent-600"
                    style={{ height: `${Math.max(6, (day.count / maxDay) * 100)}%` }}
                    title={`${day.date}: ${day.count}`}
                  >
                    <span className="pointer-events-none absolute -top-6 left-1/2 hidden -translate-x-1/2 rounded bg-navy-900 px-1.5 py-0.5 text-[9px] text-white group-hover:block">
                      {day.count}
                    </span>
                  </div>
                ))}
              </div>
            </section>
            <section className="card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tx.topUser}</p>
              <div className="mt-2 space-y-1.5">
                {stats.by_user.slice(0, 4).map((item) => (
                  <div key={item.user} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-slate-600">{item.user}</span>
                    <span className="font-semibold text-ink">{item.count}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}

      <section className="card p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block lg:col-span-2">
            <span className="label">{tx.search}</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                className="input pl-9"
                placeholder={tx.searchPlaceholder}
                value={q}
                onChange={(event) => {
                  setQ(event.target.value);
                  setPage(1);
                }}
              />
            </div>
          </label>
          <label className="block">
            <span className="label">{tx.module}</span>
            <select
              className="input"
              value={module}
              onChange={(event) => {
                setModule(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{tx.all}</option>
              {MODULES.map((item) => (
                <option key={item} value={item}>
                  {moduleLabel(item)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">{tx.result}</span>
            <select
              className="input"
              value={result}
              onChange={(event) => {
                setResult(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{tx.all}</option>
              <option value="success">{tx.success}</option>
              <option value="error">{tx.error}</option>
            </select>
          </label>
          <label className="block">
            <span className="label">{tx.period}</span>
            <select
              className="input"
              value={days}
              onChange={(event) => {
                setDays(event.target.value === "" ? "" : Number(event.target.value));
                setPage(1);
              }}
            >
              <option value="">{tx.allPeriod}</option>
              <option value={7}>{tx.days7}</option>
              <option value={30}>{tx.days30}</option>
              <option value={90}>{tx.days90}</option>
              <option value={365}>{tx.year}</option>
            </select>
          </label>
        </div>
        <div className="mt-3 flex justify-end">
          <button className="btn-ghost" onClick={refresh}>
            <Filter className="h-4 w-4" />
            {tx.apply}
          </button>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={load} />}

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="text-sm font-bold text-ink">{tx.registered}</h2>
            <p className="text-xs text-slate-500">{tx.entries.replace("{n}", String(total))}</p>
          </div>
          <Badge tone="success">
            <ShieldCheck className="h-3 w-3" /> {tx.appendOnly}
          </Badge>
        </div>
        {loading ? (
          <PageLoading label={tx.loading} />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{tx.date}</th>
                    <th>{tx.user}</th>
                    <th>{tx.action}</th>
                    <th>{tx.module}</th>
                    <th>{tx.entity}</th>
                    <th>{tx.resultCol}</th>
                    <th>{tx.detail}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                        {tx.noEvents}
                      </td>
                    </tr>
                  )}
                  {items.map((entry) => (
                    <tr key={entry.id}>
                      <td className="whitespace-nowrap text-[11px]">{formatDateTime(entry.created_at)}</td>
                      <td className="text-[11px]">{entry.user_email}</td>
                      <td className="font-medium">{actionLabel(entry.action)}</td>
                      <td><Badge tone="neutral">{moduleLabel(entry.module)}</Badge></td>
                      <td className="text-[11px]">
                        {entry.entity ?? "—"} {entry.entity_id ? `#${entry.entity_id}` : ""}
                      </td>
                      <td>
                        <Badge tone={entry.result === "success" ? "success" : "danger"}>
                          {entry.result === "success" ? tx.success : tx.error}
                        </Badge>
                      </td>
                      <td className="max-w-[280px]">
                        <p className="line-clamp-2 text-[11px] text-slate-500">{entry.detail ?? "—"}</p>
                        <p className="font-mono text-[9px] text-slate-400">
                          {entry.ip ?? "—"} {entry.session_id ? `· ${entry.session_id.slice(0, 8)}` : ""}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={pageSize} total={total} onChange={setPage} />
          </>
        )}
      </section>

      <DemoNotice>{tx.demoNotice}</DemoNotice>
    </div>
  );
}
