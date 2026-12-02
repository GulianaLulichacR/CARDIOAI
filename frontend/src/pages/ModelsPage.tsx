import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Cpu,
  Gauge,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Target,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, buildQuery } from "../lib/api";
import type { Dataset, ModelRun } from "../lib/types";
import { formatDateTime, formatNumber, formatPct } from "../lib/format";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { usePageMessages } from "../i18n/I18nContext";
import {
  Badge,
  DemoNotice,
  EmptyState,
  ErrorBanner,
  Field,
  Modal,
  PageHeader,
  PageLoading,
  Spinner,
} from "../components/ui";

interface Algorithm {
  key: string;
  name: string;
  family: string;
  description: string;
  available: boolean;
  requires: string;
}

const STATUS_TONE: Record<string, "neutral" | "info" | "success" | "warning" | "danger"> = {
  queued: "warning",
  running: "info",
  ready: "success",
  failed: "danger",
};

const M = {
  es: {
    loadError: "No se pudieron cargar los modelos.",
    trainStarted: "Entrenamiento iniciado. El progreso se actualiza automáticamente.",
    trainError: "No se pudo iniciar el entrenamiento.",
    activated: "{name} activado para inferencia.",
    activateError: "No se pudo activar el modelo.",
    eyebrow: "Machine learning",
    title: "Modelos y MLOps",
    description:
      "Entrenamiento de cinco enfoques, comparación en un holdout honesto, selección del modelo activo por validación interna y trazabilidad de hiperparámetros.",
    refresh: "Actualizar",
    training: "Entrenando…",
    trainModels: "Entrenar modelos",
    demoNotice:
      "Las métricas corresponden al dataset seleccionado y se calculan en un holdout no usado para ajustar. La selección automática del modelo activo usa validación interna o validación cruzada, nunca el holdout de prueba. Los resultados no constituyen evidencia clínica.",
    trainingInProgress:
      "Entrenamiento en curso. Esta vista se actualiza cada 4 segundos; puede continuar navegando.",
    activeModel: "Modelo activo",
    noActiveModel: "Sin modelo activo",
    trainToInfer: "Entrene los modelos para inferir",
    aucHoldout: "AUC-ROC (holdout)",
    holdoutHelp: "Conjunto de prueba no usado para ajustar",
    readyModels: "Modelos listos",
    ofRuns: "de {n} ejecuciones registradas",
    availableApproaches: "Enfoques disponibles",
    includesSurvival: "Incluye modelos de supervivencia",
    runsTitle: "Ejecuciones de entrenamiento",
    runsSubtitle: "Historial completo con estado, métricas y duración.",
    runsCount: "{n} ejecuciones",
    loadingModels: "Cargando modelos…",
    noModelsTitle: "Aún no hay modelos",
    noModelsMessage:
      "Inicie el entrenamiento de los cinco enfoques. El proceso corre en segundo plano y puede tardar varios minutos.",
    trainNow: "Entrenar ahora",
    thModel: "Modelo",
    thStatus: "Estado",
    thAuc: "AUC",
    thF1: "F1",
    thMcc: "MCC",
    thBrier: "Brier",
    thCIndex: "C-index",
    thTrained: "Entrenado",
    thActions: "Acciones",
    activeBadge: "ACTIVO",
    detail: "Detalle",
    activate: "Activar",
    rows: "{n} filas",
    years: "{n} años",
    compareTitle: "Comparación por enfoque",
    compareSubtitle: "Mejor versión lista de cada algoritmo.",
    noCompare: "Sin modelos listos para comparar.",
    thAlgorithm: "Algoritmo",
    thAucGeo: "AUC geográfica",
    thSensitivity: "Sensibilidad",
    thSpecificity: "Especificidad",
    approachesTitle: "Enfoques de modelado",
    approachesSubtitle: "Disponibilidad según dependencias instaladas.",
    protocolTitle: "Protocolo de validación",
    protocol: [
      [
        "Partición honesta",
        "Temporal solo si existe un año de cohorte informativo; si no, holdout aleatorio estratificado declarado como tal. Nunca se etiqueta un split aleatorio como temporal.",
      ],
      [
        "Sin fuga de información",
        "Optuna y el umbral se calculan solo en entrenamiento/validación interna; el holdout se usa únicamente para el reporte final. La selección del modelo activo usa validación interna o CV.",
      ],
      [
        "Métrica principal",
        "AUC-ROC en el holdout, con sensibilidad, especificidad, F1, MCC, Brier, calibración, Hosmer-Lemeshow y DCA como apoyo.",
      ],
    ] as [string, string][],
    protocolFootnote:
      "La validación es interna o en un holdout del mismo dataset. No sustituye una validación externa, una recalibración local ni una evaluación de equidad con datos de otra población.",
    trainModalTitle: "Entrenar los cinco modelos",
    trainModalDesc:
      "El proceso se ejecuta en segundo plano. Puede cerrar esta ventana y continuar usando la plataforma.",
    cancel: "Cancelar",
    starting: "Iniciando…",
    startTraining: "Iniciar entrenamiento",
    datasetLabel: "Dataset de entrenamiento",
    demoDataset: "Cohorte sintética de demostración",
    datasetRows: "{name} ({n} filas)",
    trialsLabel: "Ensayos de Optuna por modelo: {n}",
    trialsHint: "Más ensayos mejoran la búsqueda, pero aumentan el tiempo de cómputo.",
    willTrain: "Se entrenarán:",
    willTrainItems: [
      "Random Forest y XGBoost (clasificación a 10 años).",
      "Cox PH, XGBoost-Cox y LSTM-Attention-Cox (supervivencia).",
      "Validación temporal cuando el dataset aporta año de cohorte; en caso contrario, holdout aleatorio estratificado.",
      "El mejor modelo por validación interna/CV se activa automáticamente al finalizar.",
    ],
    pytorchWarning:
      "PyTorch no está disponible: el modelo LSTM se marcará como fallido, pero los otros cuatro continuarán.",
    detailTitleFallback: "Detalle del modelo",
    detailDesc: "{algorithm} · {years} años · {rows} filas de entrenamiento",
    activeModelBadge: "Modelo activo",
    activateForInference: "Activar para inferencia",
    close: "Cerrar",
    trainingFailure: "Fallo de entrenamiento",
    metricAucRoc: "AUC-ROC",
    metricPrAuc: "PR-AUC",
    metricSensitivity: "Sensibilidad",
    metricSpecificity: "Especificidad",
    metricF1: "F1",
    metricMcc: "MCC",
    metricBrier: "Brier",
    metricCIndex: "C-index",
    tabPerformance: "Discriminación",
    tabValidation: "Validación",
    tabCalibration: "Calibración y DCA",
    tabImportance: "Importancia",
    tabParams: "Parámetros",
    rocTitle: "Curva ROC · holdout",
    rocUnavailable: "Curva no disponible.",
    bootstrapTitle: "Intervalo bootstrap AUC",
    ci95: "IC 95%: {ci}",
    notAvailable: "no disponible",
    threshold: "Umbral operativo",
    calibrationSlope: "Pendiente de calibración",
    prevalence: "Prevalencia en prueba",
    testSize: "Tamaño de prueba",
    holdoutTest: "Holdout de prueba",
    cohortFrom: "Cohorte desde {year}",
    randomSplit: "Partición aleatoria estratificada",
    geoRetention: "Retención geográfica",
    regionHeld: "Región retenida: {region}",
    notApplicable: "no aplica",
    geoUnavailable: "No disponible para este dataset.",
    auc: "AUC",
    f1: "F1",
    mcc: "MCC",
    brier: "Brier",
    groupedCv: "Validación cruzada agrupada",
    cvSummary: "{strategy}: AUC {mean} ± {std} en {folds} folds. La agrupación por región evita fuga territorial.",
    cvUnavailable: "No disponible para esta ejecución.",
    calibrationTitle: "Calibración observada vs. estimada",
    noCalibration: "Sin datos de calibración.",
    dcaTitle: "Curva de decisión (DCA)",
    noDca: "Sin datos de DCA.",
    observed: "Observado",
    modelLine: "Modelo",
    treatAll: "Tratar a todos",
    importanceTitle: "Importancia global por variable",
    noImportance: "Sin importancia registrada.",
    importanceFootnote: "La importancia describe el comportamiento del modelo y no implica causalidad.",
    importanceName: "Importancia",
    status: { queued: "En cola", running: "En ejecución", ready: "Listo", failed: "Fallido" } as Record<string, string>,
  },
  en: {
    loadError: "Models could not be loaded.",
    trainStarted: "Training started. Progress updates automatically.",
    trainError: "Training could not be started.",
    activated: "{name} activated for inference.",
    activateError: "The model could not be activated.",
    eyebrow: "Machine learning",
    title: "Models & MLOps",
    description:
      "Training of five approaches, comparison on an honest holdout, active model selection by internal validation, and hyperparameter traceability.",
    refresh: "Refresh",
    training: "Training…",
    trainModels: "Train models",
    demoNotice:
      "Metrics correspond to the selected dataset and are computed on a holdout not used for tuning. Automatic active model selection uses internal validation or cross-validation, never the test holdout. Results do not constitute clinical evidence.",
    trainingInProgress:
      "Training in progress. This view refreshes every 4 seconds; you can continue browsing.",
    activeModel: "Active model",
    noActiveModel: "No active model",
    trainToInfer: "Train models to run inference",
    aucHoldout: "AUC-ROC (holdout)",
    holdoutHelp: "Test set not used for tuning",
    readyModels: "Ready models",
    ofRuns: "of {n} recorded runs",
    availableApproaches: "Available approaches",
    includesSurvival: "Includes survival models",
    runsTitle: "Training runs",
    runsSubtitle: "Full history with status, metrics, and duration.",
    runsCount: "{n} runs",
    loadingModels: "Loading models…",
    noModelsTitle: "No models yet",
    noModelsMessage:
      "Start training the five approaches. The process runs in the background and may take several minutes.",
    trainNow: "Train now",
    thModel: "Model",
    thStatus: "Status",
    thAuc: "AUC",
    thF1: "F1",
    thMcc: "MCC",
    thBrier: "Brier",
    thCIndex: "C-index",
    thTrained: "Trained",
    thActions: "Actions",
    activeBadge: "ACTIVE",
    detail: "Details",
    activate: "Activate",
    rows: "{n} rows",
    years: "{n} years",
    compareTitle: "Comparison by approach",
    compareSubtitle: "Best ready version of each algorithm.",
    noCompare: "No ready models to compare.",
    thAlgorithm: "Algorithm",
    thAucGeo: "Geographic AUC",
    thSensitivity: "Sensitivity",
    thSpecificity: "Specificity",
    approachesTitle: "Modeling approaches",
    approachesSubtitle: "Availability based on installed dependencies.",
    protocolTitle: "Validation protocol",
    protocol: [
      [
        "Honest split",
        "Temporal only when an informative cohort year exists; otherwise a stratified random holdout declared as such. A random split is never labeled as temporal.",
      ],
      [
        "No information leakage",
        "Optuna and the threshold are computed only on training/internal validation; the holdout is used only for the final report. Active model selection uses internal validation or CV.",
      ],
      [
        "Primary metric",
        "AUC-ROC on the holdout, with sensitivity, specificity, F1, MCC, Brier, calibration, Hosmer-Lemeshow, and DCA as support.",
      ],
    ] as [string, string][],
    protocolFootnote:
      "Validation is internal or on a holdout from the same dataset. It does not replace external validation, local recalibration, or fairness evaluation with data from another population.",
    trainModalTitle: "Train the five models",
    trainModalDesc:
      "The process runs in the background. You can close this window and continue using the platform.",
    cancel: "Cancel",
    starting: "Starting…",
    startTraining: "Start training",
    datasetLabel: "Training dataset",
    demoDataset: "Synthetic demonstration cohort",
    datasetRows: "{name} ({n} rows)",
    trialsLabel: "Optuna trials per model: {n}",
    trialsHint: "More trials improve the search but increase compute time.",
    willTrain: "The following will be trained:",
    willTrainItems: [
      "Random Forest and XGBoost (10-year classification).",
      "Cox PH, XGBoost-Cox, and LSTM-Attention-Cox (survival).",
      "Temporal validation when the dataset provides a cohort year; otherwise, a stratified random holdout.",
      "The best model by internal validation/CV is activated automatically when finished.",
    ],
    pytorchWarning:
      "PyTorch is not available: the LSTM model will be marked as failed, but the other four will continue.",
    detailTitleFallback: "Model details",
    detailDesc: "{algorithm} · {years} years · {rows} training rows",
    activeModelBadge: "Active model",
    activateForInference: "Activate for inference",
    close: "Close",
    trainingFailure: "Training failure",
    metricAucRoc: "AUC-ROC",
    metricPrAuc: "PR-AUC",
    metricSensitivity: "Sensitivity",
    metricSpecificity: "Specificity",
    metricF1: "F1",
    metricMcc: "MCC",
    metricBrier: "Brier",
    metricCIndex: "C-index",
    tabPerformance: "Discrimination",
    tabValidation: "Validation",
    tabCalibration: "Calibration & DCA",
    tabImportance: "Importance",
    tabParams: "Parameters",
    rocTitle: "ROC curve · holdout",
    rocUnavailable: "Curve not available.",
    bootstrapTitle: "Bootstrap AUC interval",
    ci95: "95% CI: {ci}",
    notAvailable: "not available",
    threshold: "Operating threshold",
    calibrationSlope: "Calibration slope",
    prevalence: "Test prevalence",
    testSize: "Test size",
    holdoutTest: "Test holdout",
    cohortFrom: "Cohort from {year}",
    randomSplit: "Stratified random split",
    geoRetention: "Geographic holdout",
    regionHeld: "Held-out region: {region}",
    notApplicable: "not applicable",
    geoUnavailable: "Not available for this dataset.",
    auc: "AUC",
    f1: "F1",
    mcc: "MCC",
    brier: "Brier",
    groupedCv: "Grouped cross-validation",
    cvSummary: "{strategy}: AUC {mean} ± {std} across {folds} folds. Grouping by region prevents territorial leakage.",
    cvUnavailable: "Not available for this run.",
    calibrationTitle: "Observed vs. estimated calibration",
    noCalibration: "No calibration data.",
    dcaTitle: "Decision curve (DCA)",
    noDca: "No DCA data.",
    observed: "Observed",
    modelLine: "Model",
    treatAll: "Treat all",
    importanceTitle: "Global feature importance",
    noImportance: "No importance recorded.",
    importanceFootnote: "Importance describes model behavior and does not imply causality.",
    importanceName: "Importance",
    status: { queued: "Queued", running: "Running", ready: "Ready", failed: "Failed" } as Record<string, string>,
  },
};

export default function ModelsPage() {
  const { can } = useAuth();
  const { notify } = useToast();
  const tx = usePageMessages(M);
  const [models, setModels] = useState<ModelRun[]>([]);
  const [compare, setCompare] = useState<ModelRun[]>([]);
  const [algorithms, setAlgorithms] = useState<Algorithm[]>([]);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [trainOpen, setTrainOpen] = useState(false);
  const [trials, setTrials] = useState(8);
  const [datasetId, setDatasetId] = useState<string>("");
  const [training, setTraining] = useState(false);
  const [detail, setDetail] = useState<ModelRun | null>(null);
  const [tab, setTab] = useState<"performance" | "validation" | "calibration" | "importance" | "params">("performance");
  const detailRef = useRef(detail);
  detailRef.current = detail;
  const messagesRef = useRef(tx);
  messagesRef.current = tx;

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [list, comparison] = await Promise.all([
        api.get<{ items: ModelRun[] }>("/models" + buildQuery({ page_size: 60 })),
        api.get<ModelRun[]>("/models/compare"),
      ]);
      setModels(list.items);
      setCompare(comparison);
      setError("");
      const current = detailRef.current;
      if (current) {
        const refreshed = list.items.find((item) => item.id === current.id);
        if (refreshed) setDetail(refreshed);
      }
    } catch (err) {
      if (!quiet) setError(err instanceof Error ? err.message : messagesRef.current.loadError);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    api.get<Algorithm[]>("/models/algorithms").then(setAlgorithms).catch(() => undefined);
    api.get<Dataset[]>("/datasets").then(setDatasets).catch(() => undefined);
  }, [load]);

  const anyRunning = useMemo(
    () => models.some((model) => model.status === "queued" || model.status === "running"),
    [models]
  );

  useEffect(() => {
    if (!anyRunning) return;
    const timer = window.setInterval(() => load(true), 4000);
    return () => window.clearInterval(timer);
  }, [anyRunning, load]);

  const train = async () => {
    setTraining(true);
    try {
      await api.post("/models/train", {
        dataset_id: datasetId ? Number(datasetId) : null,
        trials,
      });
      notify(tx.trainStarted, "success");
      setTrainOpen(false);
      load(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : tx.trainError, "error");
    } finally {
      setTraining(false);
    }
  };

  const activate = async (model: ModelRun) => {
    try {
      await api.post(`/models/${model.id}/activate`);
      notify(tx.activated.replace("{name}", model.name), "success");
      load(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : tx.activateError, "error");
    }
  };

  const active = models.find((model) => model.is_active);
  const bestDetail = useMemo(() => {
    if (!detail) return null;
    const metrics = detail.metrics || {};
    const disc = metrics.discrimination || {};
    return {
      metrics,
      disc,
      temporal: metrics.temporal?.metrics || {},
      geographic: metrics.geographic?.metrics || {},
      cv: metrics.cv || {},
      roc: (disc.roc_curve?.fpr || []).map((fpr: number, index: number) => ({
        fpr,
        tpr: disc.roc_curve?.tpr?.[index] ?? 0,
      })),
      calibration: disc.calibration || [],
      dca: disc.dca || [],
    };
  }, [detail]);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={tx.eyebrow}
        title={tx.title}
        description={tx.description}
        actions={
          <>
            <button className="btn-ghost" onClick={() => load()}>
              <RefreshCw className="h-4 w-4" />
              {tx.refresh}
            </button>
            {can("models", "write") && (
              <button className="btn-accent" onClick={() => setTrainOpen(true)} disabled={anyRunning}>
                <Play className="h-4 w-4" />
                {anyRunning ? tx.training : tx.trainModels}
              </button>
            )}
          </>
        }
      />

      <DemoNotice>{tx.demoNotice}</DemoNotice>

      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {anyRunning && (
        <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">
          <Spinner className="h-4 w-4" />
          {tx.trainingInProgress}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tx.activeModel}</p>
          <p className="mt-1 truncate text-sm font-bold text-ink">{active?.name ?? tx.noActiveModel}</p>
          <p className="mt-1 text-xs text-slate-500">{active ? active.algorithm : tx.trainToInfer}</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tx.aucHoldout}</p>
          <p className="mt-1 text-2xl font-bold text-ink">{active?.summary.roc_auc?.toFixed(3) ?? "—"}</p>
          <p className="mt-1 text-xs text-slate-500">{tx.holdoutHelp}</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tx.readyModels}</p>
          <p className="mt-1 text-2xl font-bold text-ink">
            {models.filter((model) => model.status === "ready").length}
          </p>
          <p className="mt-1 text-xs text-slate-500">{tx.ofRuns.replace("{n}", String(models.length))}</p>
        </div>
        <div className="card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tx.availableApproaches}</p>
          <p className="mt-1 text-2xl font-bold text-ink">
            {algorithms.filter((algorithm) => algorithm.available).length}/5
          </p>
          <p className="mt-1 text-xs text-slate-500">{tx.includesSurvival}</p>
        </div>
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="text-sm font-bold text-ink">{tx.runsTitle}</h2>
            <p className="text-xs text-slate-500">{tx.runsSubtitle}</p>
          </div>
          <Badge tone="info">{tx.runsCount.replace("{n}", String(models.length))}</Badge>
        </div>
        {loading ? (
          <PageLoading label={tx.loadingModels} />
        ) : models.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title={tx.noModelsTitle}
              message={tx.noModelsMessage}
              action={
                can("models", "write") ? (
                  <button className="btn-accent mt-2" onClick={() => setTrainOpen(true)}>
                    <Play className="h-4 w-4" />
                    {tx.trainNow}
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{tx.thModel}</th>
                  <th>{tx.thStatus}</th>
                  <th>{tx.thAuc}</th>
                  <th>{tx.thF1}</th>
                  <th>{tx.thMcc}</th>
                  <th>{tx.thBrier}</th>
                  <th>{tx.thCIndex}</th>
                  <th>{tx.thTrained}</th>
                  <th className="text-right">{tx.thActions}</th>
                </tr>
              </thead>
              <tbody>
                {models.map((model) => (
                  <tr key={model.id}>
                    <td>
                      <p className="font-semibold text-ink">{model.name}</p>
                      <p className="text-[10px] text-slate-400">
                        {model.algorithm} · {tx.rows.replace("{n}", formatNumber(model.train_rows))} · {tx.years.replace("{n}", String(model.horizon_years))}
                      </p>
                    </td>
                    <td>
                      <Badge tone={STATUS_TONE[model.status] || "neutral"}>{tx.status[model.status] ?? model.status}</Badge>
                      {model.is_active && <span className="ml-1 text-[10px] font-bold text-emerald-600">{tx.activeBadge}</span>}
                    </td>
                    <td className="font-semibold">{model.summary.roc_auc?.toFixed(3) ?? "—"}</td>
                    <td>{model.summary.f1?.toFixed(3) ?? "—"}</td>
                    <td>{model.summary.mcc?.toFixed(3) ?? "—"}</td>
                    <td>{model.summary.brier?.toFixed(3) ?? "—"}</td>
                    <td>{model.metrics?.c_index_temporal?.toFixed?.(3) ?? "—"}</td>
                    <td>
                      <p className="text-[11px]">{model.trained_at ? formatDateTime(model.trained_at) : "—"}</p>
                      <p className="text-[10px] text-slate-400">
                        {model.duration_seconds ? `${model.duration_seconds.toFixed(0)} s` : "—"}
                      </p>
                    </td>
                    <td>
                      <div className="flex justify-end gap-1">
                        <button className="btn-ghost px-2 py-1 text-[11px]" onClick={() => { setDetail(model); setTab("performance"); }}>
                          {tx.detail}
                        </button>
                        {can("models", "write") && model.status === "ready" && !model.is_active && (
                          <button className="btn-ghost px-2 py-1 text-[11px]" onClick={() => activate(model)}>
                            {tx.activate}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-bold text-ink">{tx.compareTitle}</h2>
              <p className="text-xs text-slate-500">{tx.compareSubtitle}</p>
            </div>
            <BarChart3 className="h-4 w-4 text-slate-400" />
          </div>
          {compare.length === 0 ? (
            <p className="px-5 py-8 text-sm text-slate-500">{tx.noCompare}</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{tx.thAlgorithm}</th>
                    <th>{tx.aucHoldout}</th>
                    <th>{tx.thAucGeo}</th>
                    <th>{tx.thSensitivity}</th>
                    <th>{tx.thSpecificity}</th>
                    <th>{tx.thMcc}</th>
                  </tr>
                </thead>
                <tbody>
                  {compare.map((model) => (
                    <tr key={model.id}>
                      <td>
                        <p className="font-semibold text-ink">{model.name}</p>
                        <p className="text-[10px] text-slate-400">{model.validation_strategy}</p>
                      </td>
                      <td className="font-semibold">{model.summary.roc_auc?.toFixed(3) ?? "—"}</td>
                      <td>{model.metrics?.geographic?.metrics?.roc_auc?.toFixed?.(3) ?? "—"}</td>
                      <td>{model.summary.sensitivity?.toFixed(3) ?? "—"}</td>
                      <td>{model.summary.specificity?.toFixed(3) ?? "—"}</td>
                      <td>{model.summary.mcc?.toFixed(3) ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-bold text-ink">{tx.approachesTitle}</h2>
              <p className="text-xs text-slate-500">{tx.approachesSubtitle}</p>
            </div>
          </div>
          <div className="divide-y divide-slate-50">
            {algorithms.map((algorithm) => (
              <div key={algorithm.key} className="flex items-start gap-3 px-5 py-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-700">
                  {algorithm.family === "deep" ? <Cpu className="h-4 w-4" /> : <BrainCircuit className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-semibold text-ink">{algorithm.name}</p>
                    {algorithm.available ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                    )}
                  </div>
                  <p className="text-[11px] leading-snug text-slate-500">{algorithm.description}</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">{algorithm.requires}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card p-5">
        <h2 className="text-sm font-bold text-ink">{tx.protocolTitle}</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {tx.protocol.map(([title, text]) => (
            <div key={title} className="rounded-lg border border-slate-100 bg-slate-50/50 p-4">
              <p className="text-xs font-bold text-ink">{title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{text}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[10px] leading-relaxed text-slate-400">{tx.protocolFootnote}</p>
      </section>

      <Modal
        open={trainOpen}
        onClose={() => setTrainOpen(false)}
        title={tx.trainModalTitle}
        description={tx.trainModalDesc}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setTrainOpen(false)}>
              {tx.cancel}
            </button>
            <button className="btn-accent" onClick={train} disabled={training}>
              {training ? <Spinner className="h-4 w-4 text-white" /> : <Play className="h-4 w-4" />}
              {training ? tx.starting : tx.startTraining}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label={tx.datasetLabel}>
            <select className="input" value={datasetId} onChange={(event) => setDatasetId(event.target.value)}>
              <option value="">{tx.demoDataset}</option>
              {datasets.map((dataset) => (
                <option key={dataset.id} value={dataset.id}>
                  {tx.datasetRows.replace("{name}", dataset.name).replace("{n}", String(dataset.rows_count))}
                </option>
              ))}
            </select>
          </Field>
          <Field label={tx.trialsLabel.replace("{n}", String(trials))} hint={tx.trialsHint}>
            <input
              type="range"
              min={1}
              max={20}
              value={trials}
              onChange={(event) => setTrials(Number(event.target.value))}
              className="w-full accent-accent-600"
            />
          </Field>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
            <p className="font-semibold text-ink">{tx.willTrain}</p>
            <ul className="mt-2 space-y-1">
              {tx.willTrainItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          {!algorithms.find((algorithm) => algorithm.key === "lstm_attention_cox")?.available && (
            <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {tx.pytorchWarning}
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail?.name ?? tx.detailTitleFallback}
        description={
          detail
            ? tx.detailDesc
                .replace("{algorithm}", detail.algorithm)
                .replace("{years}", String(detail.horizon_years))
                .replace("{rows}", formatNumber(detail.train_rows))
            : undefined
        }
        size="xl"
        footer={
          detail ? (
            <>
              {detail.is_active ? (
                <Badge tone="success">{tx.activeModelBadge}</Badge>
              ) : (
                can("models", "write") &&
                detail.status === "ready" && (
                  <button className="btn-accent" onClick={() => activate(detail)}>
                    <Target className="h-4 w-4" />
                    {tx.activateForInference}
                  </button>
                )
              )}
              <button className="btn-primary" onClick={() => setDetail(null)}>
                {tx.close}
              </button>
            </>
          ) : undefined
        }
      >
        {detail && bestDetail && (
          <div className="space-y-4">
            {detail.status === "failed" && detail.error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <p className="font-semibold">{tx.trainingFailure}</p>
                <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap font-mono text-[10px]">{detail.error}</pre>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                [tx.metricAucRoc, bestDetail.disc.roc_auc?.toFixed?.(3) ?? "—"],
                [tx.metricPrAuc, bestDetail.disc.pr_auc?.toFixed?.(3) ?? "—"],
                [tx.metricSensitivity, bestDetail.disc.sensitivity?.toFixed?.(3) ?? "—"],
                [tx.metricSpecificity, bestDetail.disc.specificity?.toFixed?.(3) ?? "—"],
                [tx.metricF1, bestDetail.disc.f1?.toFixed?.(3) ?? "—"],
                [tx.metricMcc, bestDetail.disc.mcc?.toFixed?.(3) ?? "—"],
                [tx.metricBrier, bestDetail.disc.brier?.toFixed?.(3) ?? "—"],
                [tx.metricCIndex, detail.metrics?.c_index_temporal?.toFixed?.(3) ?? "—"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5">
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
                  <p className="mt-0.5 text-base font-bold text-ink">{value}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {([
                ["performance", tx.tabPerformance],
                ["validation", tx.tabValidation],
                ["calibration", tx.tabCalibration],
                ["importance", tx.tabImportance],
                ["params", tx.tabParams],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={
                    tab === key
                      ? "rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white"
                      : "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  }
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === "performance" && (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-lg border border-slate-100 p-3">
                  <p className="mb-2 text-xs font-bold text-ink">{tx.rocTitle}</p>
                  {bestDetail.roc.length > 1 ? (
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={bestDetail.roc} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e6edf6" />
                          <XAxis dataKey="fpr" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} domain={[0, 1]} />
                          <YAxis tick={{ fontSize: 9 }} tickLine={false} axisLine={false} domain={[0, 1]} />
                          <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                          <ReferenceLine x={0} y={0} stroke="#cbd5e1" strokeDasharray="4 4" />
                          <Line type="monotone" dataKey="tpr" name="TPR" stroke="#2577eb" strokeWidth={2} dot={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="py-8 text-center text-xs text-slate-400">{tx.rocUnavailable}</p>
                  )}
                </div>
                <div className="rounded-lg border border-slate-100 p-3">
                  <p className="mb-2 text-xs font-bold text-ink">{tx.bootstrapTitle}</p>
                  <div className="flex h-32 flex-col items-center justify-center rounded-lg bg-slate-50">
                    <p className="text-3xl font-bold text-ink">{bestDetail.disc.roc_auc?.toFixed?.(3) ?? "—"}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {tx.ci95.replace(
                        "{ci}",
                        Array.isArray(bestDetail.disc.auc_ci) ? bestDetail.disc.auc_ci.join(" – ") : tx.notAvailable
                      )}
                    </p>
                  </div>
                  <div className="mt-3 space-y-1.5 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-500">{tx.threshold}</span>
                      <span className="font-semibold">{bestDetail.disc.threshold?.toFixed?.(3) ?? "—"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{tx.calibrationSlope}</span>
                      <span className="font-semibold">{bestDetail.disc.calibration_slope ?? "—"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{tx.prevalence}</span>
                      <span className="font-semibold">{formatPct(bestDetail.disc.prevalence)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{tx.testSize}</span>
                      <span className="font-semibold">{formatNumber(bestDetail.disc.n)}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === "validation" && (
              <div className="space-y-3">
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-slate-100 p-4">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-accent-600" />
                      <p className="text-xs font-bold text-ink">{tx.holdoutTest}</p>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {bestDetail.metrics.temporal?.split_type === "temporal"
                        ? tx.cohortFrom.replace("{year}", String(bestDetail.metrics.temporal?.cutoff_year ?? "—"))
                        : tx.randomSplit}{" "}
                      · n = {formatNumber(bestDetail.metrics.temporal?.n)}
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                      <p>{tx.auc}: <strong>{bestDetail.temporal.roc_auc?.toFixed?.(3) ?? "—"}</strong></p>
                      <p>{tx.f1}: <strong>{bestDetail.temporal.f1?.toFixed?.(3) ?? "—"}</strong></p>
                      <p>{tx.mcc}: <strong>{bestDetail.temporal.mcc?.toFixed?.(3) ?? "—"}</strong></p>
                      <p>{tx.brier}: <strong>{bestDetail.temporal.brier?.toFixed?.(3) ?? "—"}</strong></p>
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-100 p-4">
                    <div className="flex items-center gap-2">
                      <Gauge className="h-4 w-4 text-accent-600" />
                      <p className="text-xs font-bold text-ink">{tx.geoRetention}</p>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {tx.regionHeld.replace("{region}", bestDetail.metrics.geographic?.region ?? tx.notApplicable)} · n ={" "}
                      {formatNumber(bestDetail.metrics.geographic?.n)}
                    </p>
                    {!bestDetail.metrics.geographic?.region && (
                      <p className="mt-2 text-[10px] text-amber-700">
                        {bestDetail.metrics.geographic?.note ?? tx.geoUnavailable}
                      </p>
                    )}
                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                      <p>{tx.auc}: <strong>{bestDetail.geographic.roc_auc?.toFixed?.(3) ?? "—"}</strong></p>
                      <p>{tx.f1}: <strong>{bestDetail.geographic.f1?.toFixed?.(3) ?? "—"}</strong></p>
                      <p>{tx.mcc}: <strong>{bestDetail.geographic.mcc?.toFixed?.(3) ?? "—"}</strong></p>
                      <p>{tx.brier}: <strong>{bestDetail.geographic.brier?.toFixed?.(3) ?? "—"}</strong></p>
                    </div>
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 p-4 text-[11px] leading-relaxed text-slate-600">
                  <p className="font-semibold text-ink">{tx.groupedCv}</p>
                  {bestDetail.cv?.roc_auc_mean !== undefined ? (
                    <p className="mt-1">
                      {tx.cvSummary
                        .replace("{strategy}", String(bestDetail.cv.strategy))
                        .replace("{mean}", String(bestDetail.cv.roc_auc_mean))
                        .replace("{std}", String(bestDetail.cv.roc_auc_std))
                        .replace("{folds}", String(bestDetail.cv.folds))}
                    </p>
                  ) : (
                    <p className="mt-1">{tx.cvUnavailable}</p>
                  )}
                  <p className="mt-2 text-slate-500">{detail.validation_strategy}</p>
                </div>
              </div>
            )}

            {tab === "calibration" && (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-lg border border-slate-100 p-3">
                  <p className="mb-2 text-xs font-bold text-ink">{tx.calibrationTitle}</p>
                  {bestDetail.calibration.length > 0 ? (
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={bestDetail.calibration} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e6edf6" />
                          <XAxis dataKey="mean_pred" tick={{ fontSize: 9 }} domain={[0, 1]} tickLine={false} axisLine={false} />
                          <YAxis tick={{ fontSize: 9 }} domain={[0, 1]} tickLine={false} axisLine={false} />
                          <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                          <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} stroke="#94a3b8" strokeDasharray="4 4" />
                          <Line type="monotone" dataKey="frac_pos" name={tx.observed} stroke="#c53030" strokeWidth={2} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="py-8 text-center text-xs text-slate-400">{tx.noCalibration}</p>
                  )}
                </div>
                <div className="rounded-lg border border-slate-100 p-3">
                  <p className="mb-2 text-xs font-bold text-ink">{tx.dcaTitle}</p>
                  {bestDetail.dca.length > 0 ? (
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={bestDetail.dca} margin={{ top: 5, right: 10, left: -18, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e6edf6" />
                          <XAxis dataKey="threshold" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                          <YAxis tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                          <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                          <ReferenceLine y={0} stroke="#94a3b8" />
                          <Line type="monotone" dataKey="model" name={tx.modelLine} stroke="#2577eb" strokeWidth={2} dot={false} />
                          <Line type="monotone" dataKey="treat_all" name={tx.treatAll} stroke="#c53030" strokeDasharray="4 4" dot={false} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="py-8 text-center text-xs text-slate-400">{tx.noDca}</p>
                  )}
                </div>
              </div>
            )}

            {tab === "importance" && (
              <div className="rounded-lg border border-slate-100 p-3">
                <p className="mb-2 text-xs font-bold text-ink">{tx.importanceTitle}</p>
                {detail.feature_importance.length > 0 ? (
                  <div style={{ height: Math.max(240, detail.feature_importance.length * 30) }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={detail.feature_importance}
                        layout="vertical"
                        margin={{ top: 0, right: 20, left: 100, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e6edf6" horizontal={false} />
                        <XAxis type="number" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                        <YAxis type="category" dataKey="label" width={100} tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                        <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                        <Bar dataKey="importance" name={tx.importanceName} fill="#4777aa" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="py-8 text-center text-xs text-slate-400">{tx.noImportance}</p>
                )}
                <p className="mt-1 text-[10px] text-slate-400">{tx.importanceFootnote}</p>
              </div>
            )}

            {tab === "params" && (
              <pre className="max-h-80 overflow-auto rounded-lg bg-navy-950 p-4 text-[11px] leading-relaxed text-navy-100">
                {JSON.stringify(detail.params, null, 2)}
              </pre>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
