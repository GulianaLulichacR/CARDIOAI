import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BrainCircuit,
  Database,
  Gauge,
  HeartPulse,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, buildQuery } from "../lib/api";
import type { DashboardData } from "../lib/types";
import { formatDate, formatNumber, formatPct, relativeTime, riskLabel } from "../lib/format";
import { usePageMessages } from "../i18n/I18nContext";
import {
  Badge,
  DemoNotice,
  ErrorBanner,
  KpiCard,
  PageHeader,
  PageLoading,
  RiskBadge,
} from "../components/ui";

const RISK_FILL: Record<string, string> = { bajo: "#2f855a", moderado: "#b7791f", alto: "#c53030" };

const M = {
  es: {
    eyebrow: "Panel de control",
    title: "Dashboard operacional",
    description:
      "Estado de la cohorte, actividad de predicción, calidad de datos y rendimiento de los modelos. Todos los indicadores provienen del entorno de demostración.",
    allRegions: "Todas las regiones",
    days30: "30 días",
    days90: "90 días",
    days180: "180 días",
    days365: "365 días",
    refresh: "Actualizar",
    loadError: "No se pudo cargar el dashboard.",
    noData: "Sin datos disponibles.",
    loading: "Calculando indicadores del dashboard…",
    kpiPatients: "Pacientes activos",
    kpiPatientsHint: "Registros disponibles en la cohorte",
    kpiPredictions: "Predicciones del periodo",
    kpiPredictionsHint: "{total} acumuladas · {risk} riesgo medio",
    kpiHighRisk: "Riesgo alto",
    kpiHighRiskHint: "{n} casos sobre umbral de demostración",
    kpiModels: "Modelos listos",
    kpiModelsHint: "Calidad de datos: {quality}",
    trendTitle: "Tendencia de predicciones",
    trendSubtitle: "Volumen mensual y proporción de riesgo alto.",
    last12: "Últimos 12 meses",
    seriesTotal: "Predicciones",
    seriesHigh: "Riesgo alto",
    stratTitle: "Estratificación",
    stratSubtitle: "Distribución por nivel de riesgo.",
    ageTitle: "Perfil etario",
    ageSubtitle: "Pacientes activos por grupo de edad.",
    seriesPatients: "Pacientes",
    regionTitle: "Riesgo medio por región",
    regionSubtitle: "Predicciones del periodo seleccionado.",
    viewMap: "Ver mapa",
    noDataShort: "Sin datos",
    activeModelTitle: "Modelo activo",
    activeModelSubtitle: "Selección automática por AUC temporal.",
    aucTemporal: "AUC-ROC temporal",
    trained: "Entrenado",
    synthetic: "Datos sintéticos",
    active: "Activo",
    newPrediction: "Nueva predicción",
    noActiveModel: "Sin modelo activo",
    noActiveModelHint: "Entrene los cinco modelos para habilitar la inferencia.",
    goModels: "Ir a modelos",
    comparisonTitle: "Comparación de modelos",
    comparisonSubtitle: "Mejor versión lista por algoritmo, ordenada por AUC temporal.",
    manageModels: "Gestionar modelos",
    colModel: "Modelo",
    colAuc: "AUC-ROC",
    colF1: "F1",
    colMcc: "MCC",
    colTraining: "Entrenamiento",
    colStatus: "Estado",
    noModels: "Aún no hay modelos entrenados.",
    rows: "{n} filas",
    ready: "Listo",
    alertsTitle: "Alertas recientes",
    alertsSubtitle: "Eventos del sistema y de predicción.",
    noAlerts: "Sin alertas pendientes.",
    activityTitle: "Actividad reciente",
    activitySubtitle: "Últimos eventos registrados en la bitácora.",
    noActivity: "Sin actividad registrada.",
    platformTitle: "Estado de la plataforma",
    platformSubtitle: "Resumen de capacidades y datos disponibles.",
    datasetsCount: "{n} datasets",
    datasetsHint: "Incluye cohorte sintética base",
    auditActive: "Auditoría activa",
    auditActiveHint: "Bitácora append-only",
    alertsCount: "{n} alertas",
    unread: "Sin leer",
    meanRisk: "Riesgo medio del periodo",
    qualityUnavailable: "—",
    qualityValue: "{n}/100",
  },
  en: {
    eyebrow: "Control panel",
    title: "Operational dashboard",
    description:
      "Cohort status, prediction activity, data quality and model performance. All indicators come from the demonstration environment.",
    allRegions: "All regions",
    days30: "30 days",
    days90: "90 days",
    days180: "180 days",
    days365: "365 days",
    refresh: "Refresh",
    loadError: "The dashboard could not be loaded.",
    noData: "No data available.",
    loading: "Calculating dashboard indicators…",
    kpiPatients: "Active patients",
    kpiPatientsHint: "Records available in the cohort",
    kpiPredictions: "Predictions in period",
    kpiPredictionsHint: "{total} cumulative · {risk} mean risk",
    kpiHighRisk: "High risk",
    kpiHighRiskHint: "{n} cases above the demonstration threshold",
    kpiModels: "Ready models",
    kpiModelsHint: "Data quality: {quality}",
    trendTitle: "Prediction trend",
    trendSubtitle: "Monthly volume and share of high risk.",
    last12: "Last 12 months",
    seriesTotal: "Predictions",
    seriesHigh: "High risk",
    stratTitle: "Stratification",
    stratSubtitle: "Distribution by risk level.",
    ageTitle: "Age profile",
    ageSubtitle: "Active patients by age group.",
    seriesPatients: "Patients",
    regionTitle: "Mean risk by region",
    regionSubtitle: "Predictions in the selected period.",
    viewMap: "View map",
    noDataShort: "No data",
    activeModelTitle: "Active model",
    activeModelSubtitle: "Automatic selection by temporal AUC.",
    aucTemporal: "Temporal AUC-ROC",
    trained: "Trained",
    synthetic: "Synthetic data",
    active: "Active",
    newPrediction: "New prediction",
    noActiveModel: "No active model",
    noActiveModelHint: "Train the five models to enable inference.",
    goModels: "Go to models",
    comparisonTitle: "Model comparison",
    comparisonSubtitle: "Best ready version per algorithm, sorted by temporal AUC.",
    manageModels: "Manage models",
    colModel: "Model",
    colAuc: "AUC-ROC",
    colF1: "F1",
    colMcc: "MCC",
    colTraining: "Training",
    colStatus: "Status",
    noModels: "No models have been trained yet.",
    rows: "{n} rows",
    ready: "Ready",
    alertsTitle: "Recent alerts",
    alertsSubtitle: "System and prediction events.",
    noAlerts: "No pending alerts.",
    activityTitle: "Recent activity",
    activitySubtitle: "Latest events recorded in the audit log.",
    noActivity: "No recorded activity.",
    platformTitle: "Platform status",
    platformSubtitle: "Summary of capabilities and available data.",
    datasetsCount: "{n} datasets",
    datasetsHint: "Includes the base synthetic cohort",
    auditActive: "Audit active",
    auditActiveHint: "Append-only log",
    alertsCount: "{n} alerts",
    unread: "Unread",
    meanRisk: "Mean risk in period",
    qualityUnavailable: "—",
    qualityValue: "{n}/100",
  },
};

export default function DashboardPage() {
  const tx = usePageMessages(M);
  const [data, setData] = useState<DashboardData | null>(null);
  const [days, setDays] = useState(180);
  const [region, setRegion] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError("");
    try {
      const payload = await api.get<DashboardData>(`/dashboard/summary${buildQuery({ days, region })}`);
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : tx.loadError);
    } finally {
      setLoading(false);
    }
  }, [days, region, tx.loadError]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  if (loading && !data) return <PageLoading label={tx.loading} />;
  if (!data) return <ErrorBanner message={error || tx.noData} onRetry={load} />;

  const kpis = data.kpis;
  const regions = data.regions.slice(0, 8);
  const maxRegionRisk = Math.max(0.35, ...regions.map((r) => r.mean_risk ?? 0));
  const quality =
    kpis.quality_score === null
      ? tx.qualityUnavailable
      : tx.qualityValue.replace("{n}", String(kpis.quality_score));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tx.eyebrow}
        title={tx.title}
        description={tx.description}
        actions={
          <>
            <select className="input w-auto" value={region} onChange={(event) => setRegion(event.target.value)}>
              <option value="">{tx.allRegions}</option>
              {data.regions.map((item) => (
                <option key={item.region} value={item.region}>
                  {item.region}
                </option>
              ))}
            </select>
            <select className="input w-auto" value={days} onChange={(event) => setDays(Number(event.target.value))}>
              <option value={30}>{tx.days30}</option>
              <option value={90}>{tx.days90}</option>
              <option value={180}>{tx.days180}</option>
              <option value={365}>{tx.days365}</option>
            </select>
            <button onClick={load} className="btn-ghost" title={tx.refresh}>
              <RefreshCw className="h-4 w-4" />
              {tx.refresh}
            </button>
          </>
        }
      />

      <DemoNotice>{data.disclaimer}</DemoNotice>
      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label={tx.kpiPatients}
          value={formatNumber(kpis.patients)}
          hint={tx.kpiPatientsHint}
          icon={<Users className="h-4 w-4" />}
        />
        <KpiCard
          label={tx.kpiPredictions}
          value={formatNumber(kpis.predictions_window)}
          hint={tx.kpiPredictionsHint
            .replace("{total}", formatNumber(kpis.predictions))
            .replace("{risk}", formatPct(kpis.mean_risk))}
          icon={<Activity className="h-4 w-4" />}
        />
        <KpiCard
          label={tx.kpiHighRisk}
          value={formatPct(kpis.high_risk_pct)}
          hint={tx.kpiHighRiskHint.replace("{n}", formatNumber(kpis.high_risk_window))}
          icon={<HeartPulse className="h-4 w-4" />}
          tone={kpis.high_risk_pct > 20 ? "danger" : "warning"}
        />
        <KpiCard
          label={tx.kpiModels}
          value={formatNumber(kpis.models_ready)}
          hint={tx.kpiModelsHint.replace("{quality}", quality)}
          icon={<BrainCircuit className="h-4 w-4" />}
          tone="success"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-bold text-ink">{tx.trendTitle}</h2>
              <p className="text-xs text-slate-500">{tx.trendSubtitle}</p>
            </div>
            <Badge tone="info">{tx.last12}</Badge>
          </div>
          <div className="h-64 px-3 py-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.trend} margin={{ top: 5, right: 12, left: -14, bottom: 0 }}>
                <defs>
                  <linearGradient id="totalGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2577eb" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2577eb" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e6edf6" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Area type="monotone" dataKey="total" name={tx.seriesTotal} stroke="#2577eb" strokeWidth={2} fill="url(#totalGradient)" />
                <Area type="monotone" dataKey="alto" name={tx.seriesHigh} stroke="#c53030" strokeWidth={2} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-bold text-ink">{tx.stratTitle}</h2>
              <p className="text-xs text-slate-500">{tx.stratSubtitle}</p>
            </div>
          </div>
          <div className="h-52 px-2 pt-3">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.risk_distribution}
                  dataKey="count"
                  nameKey="level"
                  innerRadius={46}
                  outerRadius={72}
                  paddingAngle={3}
                >
                  {data.risk_distribution.map((entry) => (
                    <Cell key={entry.level} fill={RISK_FILL[entry.level] || "#94a3b8"} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number, name: string) => [value, riskLabel(name)]}
                  contentStyle={{ fontSize: 12, borderRadius: 8 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 px-5 pb-4">
            {data.risk_distribution.map((item) => (
              <div key={item.level} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-600">
                  <span className="h-2 w-2 rounded-full" style={{ background: RISK_FILL[item.level] }} />
                  {riskLabel(item.level)}
                </span>
                <span className="font-semibold text-ink">{formatNumber(item.count)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-bold text-ink">{tx.ageTitle}</h2>
              <p className="text-xs text-slate-500">{tx.ageSubtitle}</p>
            </div>
          </div>
          <div className="h-56 px-3 py-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.age_distribution} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e6edf6" vertical={false} />
                <XAxis dataKey="bucket" tick={{ fontSize: 9, fill: "#64748b" }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "#64748b" }} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Bar dataKey="count" name={tx.seriesPatients} fill="#4777aa" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-bold text-ink">{tx.regionTitle}</h2>
              <p className="text-xs text-slate-500">{tx.regionSubtitle}</p>
            </div>
            <Link to="/geography" className="link text-[11px]">
              {tx.viewMap}
            </Link>
          </div>
          <div className="space-y-2.5 px-5 py-4">
            {regions.map((item) => (
              <div key={item.region}>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="truncate font-medium text-slate-600">{item.region}</span>
                  <span className="ml-2 shrink-0 font-semibold text-ink">
                    {item.mean_risk === null ? tx.noDataShort : formatPct(item.mean_risk)}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-accent-500"
                    style={{ width: `${Math.min(100, ((item.mean_risk ?? 0) / maxRegionRisk) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-bold text-ink">{tx.activeModelTitle}</h2>
              <p className="text-xs text-slate-500">{tx.activeModelSubtitle}</p>
            </div>
          </div>
          {data.active_model ? (
            <div className="px-5 py-5">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-50 text-accent-700">
                  <BrainCircuit className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{data.active_model.name}</p>
                  <p className="text-[11px] text-slate-500">{data.active_model.algorithm}</p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{tx.aucTemporal}</p>
                  <p className="mt-0.5 text-xl font-bold text-ink">
                    {data.active_model.roc_auc === null ? "—" : data.active_model.roc_auc.toFixed(3)}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{tx.trained}</p>
                  <p className="mt-0.5 text-xs font-semibold text-ink">{formatDate(data.active_model.trained_at)}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {data.active_model.is_demo && <Badge tone="warning">{tx.synthetic}</Badge>}
                <Badge tone="success">{tx.active}</Badge>
              </div>
              <Link to="/prediction" className="btn-accent mt-5 w-full">
                <Gauge className="h-4 w-4" />
                {tx.newPrediction}
              </Link>
            </div>
          ) : (
            <div className="px-5 py-8 text-center">
              <AlertTriangle className="mx-auto h-7 w-7 text-amber-500" />
              <p className="mt-2 text-sm font-semibold text-ink">{tx.noActiveModel}</p>
              <p className="mt-1 text-xs text-slate-500">{tx.noActiveModelHint}</p>
              <Link to="/models" className="btn-primary mt-4">
                {tx.goModels}
              </Link>
            </div>
          )}
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-bold text-ink">{tx.comparisonTitle}</h2>
              <p className="text-xs text-slate-500">{tx.comparisonSubtitle}</p>
            </div>
            <Link to="/models" className="link text-[11px]">
              {tx.manageModels}
            </Link>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{tx.colModel}</th>
                  <th>{tx.colAuc}</th>
                  <th>{tx.colF1}</th>
                  <th>{tx.colMcc}</th>
                  <th>{tx.colTraining}</th>
                  <th>{tx.colStatus}</th>
                </tr>
              </thead>
              <tbody>
                {data.model_comparison.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                      {tx.noModels}
                    </td>
                  </tr>
                )}
                {data.model_comparison.map((model) => (
                  <tr key={model.id}>
                    <td>
                      <p className="font-semibold text-ink">{model.name}</p>
                      <p className="text-[11px] text-slate-400">{model.algorithm}</p>
                    </td>
                    <td className="font-semibold">{model.roc_auc?.toFixed(3) ?? "—"}</td>
                    <td>{model.f1?.toFixed(3) ?? "—"}</td>
                    <td>{model.mcc?.toFixed(3) ?? "—"}</td>
                    <td>{tx.rows.replace("{n}", formatNumber(model.train_rows))}</td>
                    <td>{model.is_active ? <Badge tone="success">{tx.active}</Badge> : <Badge>{tx.ready}</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-bold text-ink">{tx.alertsTitle}</h2>
              <p className="text-xs text-slate-500">{tx.alertsSubtitle}</p>
            </div>
          </div>
          <div className="divide-y divide-slate-50">
            {data.alerts.length === 0 && <p className="px-5 py-6 text-sm text-slate-500">{tx.noAlerts}</p>}
            {data.alerts.map((alert) => (
              <div key={alert.id} className="px-5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{alert.type}</span>
                  <span className="text-[10px] text-slate-400">{relativeTime(alert.created_at)}</span>
                </div>
                <p className="mt-1 text-xs font-semibold text-ink">{alert.title}</p>
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-500">{alert.message}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-bold text-ink">{tx.activityTitle}</h2>
              <p className="text-xs text-slate-500">{tx.activitySubtitle}</p>
            </div>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="divide-y divide-slate-50">
            {data.recent_activity.length === 0 && (
              <p className="px-5 py-6 text-sm text-slate-500">{tx.noActivity}</p>
            )}
            {data.recent_activity.map((entry) => (
              <div key={entry.id} className="flex items-start justify-between gap-3 px-5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-ink">{entry.action}</p>
                  <p className="truncate text-[11px] text-slate-500">
                    {entry.user_email} · {entry.module}
                  </p>
                </div>
                <span className="shrink-0 text-[10px] text-slate-400">{relativeTime(entry.created_at)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-bold text-ink">{tx.platformTitle}</h2>
              <p className="text-xs text-slate-500">{tx.platformSubtitle}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 p-5">
            <div className="rounded-lg border border-slate-100 p-3">
              <Database className="h-4 w-4 text-accent-600" />
              <p className="mt-2 text-xs font-semibold text-ink">
                {tx.datasetsCount.replace("{n}", formatNumber(kpis.datasets))}
              </p>
              <p className="text-[11px] text-slate-500">{tx.datasetsHint}</p>
            </div>
            <div className="rounded-lg border border-slate-100 p-3">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <p className="mt-2 text-xs font-semibold text-ink">{tx.auditActive}</p>
              <p className="text-[11px] text-slate-500">{tx.auditActiveHint}</p>
            </div>
            <div className="rounded-lg border border-slate-100 p-3">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <p className="mt-2 text-xs font-semibold text-ink">
                {tx.alertsCount.replace("{n}", formatNumber(kpis.unread_alerts))}
              </p>
              <p className="text-[11px] text-slate-500">{tx.unread}</p>
            </div>
            <div className="rounded-lg border border-slate-100 p-3">
              <ArrowUpRight className="h-4 w-4 text-navy-600" />
              <p className="mt-2 text-xs font-semibold text-ink">{formatPct(kpis.mean_risk)}</p>
              <p className="text-[11px] text-slate-500">{tx.meanRisk}</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
