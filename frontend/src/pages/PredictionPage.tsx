import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  FileUp,
  Gauge,
  Info,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  RadialBar,
  RadialBarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, buildQuery } from "../lib/api";
import type { ModelRun, Patient, Prediction } from "../lib/types";
import { formatDate, formatPct, riskColor, riskLabel } from "../lib/format";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { usePageMessages } from "../i18n/I18nContext";
import {
  Badge,
  DemoNotice,
  ErrorBanner,
  Field,
  Modal,
  PageHeader,
  PageLoading,
  RiskBadge,
  Spinner,
} from "../components/ui";

interface FormState {
  age: number;
  sex: string;
  region: string;
  urban: boolean;
  education: string;
  income_level: string;
  smoking: string;
  physical_activity_min: number;
  alcohol_units: number;
  bmi: number;
  systolic_bp: number;
  diastolic_bp: number;
  cholesterol_total: number;
  hdl: number;
  glucose: number;
  diabetes: boolean;
  hypertension: boolean;
  family_history: boolean;
  pm25: number;
  green_space: number;
  stress_level: number;
  patient_id: number | null;
  model_run_id: number | null;
}

const DEFAULT_FORM: FormState = {
  age: 58,
  sex: "F",
  region: "Bogotá D.C.",
  urban: true,
  education: "secundaria",
  income_level: "medio",
  smoking: "nunca",
  physical_activity_min: 150,
  alcohol_units: 2,
  bmi: 27,
  systolic_bp: 128,
  diastolic_bp: 80,
  cholesterol_total: 200,
  hdl: 50,
  glucose: 100,
  diabetes: false,
  hypertension: false,
  family_history: false,
  pm25: 14,
  green_space: 18,
  stress_level: 5,
  patient_id: null,
  model_run_id: null,
};

const M = {
  es: {
    loadError: "No se pudo preparar el módulo de predicción.",
    selectModelError: "Seleccione un modelo listo para inferencia.",
    predictionSaved: "Predicción calculada y registrada.",
    predictionError: "No se pudo calcular la predicción.",
    selectCsv: "Seleccione un archivo CSV.",
    batchProcessed: "Lote procesado: {n} registros.",
    batchError: "No se pudo procesar el lote.",
    loadingEngine: "Preparando motor de inferencia…",
    eyebrow: "Inferencia",
    title: "Predicción y estratificación",
    description:
      "Estimación individual o por lote con el modelo activo, umbral operativo documentado y explicación local de las contribuciones.",
    noActiveModel: "Sin modelo activo",
    demoNotice:
      "Resultado de investigación; el origen de los datos depende del modelo activo. No es diagnóstico, no prescribe tratamiento y no sustituye la valoración de un profesional de la salud.",
    noModelsTitle: "No hay modelos listos",
    noModelsMessage:
      "Entrene los modelos desde el módulo de Machine Learning. Al finalizar, el mejor AUC temporal se activa automáticamente y podrá generar predicciones.",
    goModels: "Ir a modelos",
    tabIndividual: "Predicción individual",
    tabBatch: "Predicción por lote",
    tabHistory: "Historial reciente",
    recordTitle: "Datos del registro",
    recordSubtitle: "Puede partir de un paciente existente o ingresar valores.",
    viewRecord: "Ver ficha",
    patientOptional: "Paciente de la cohorte (opcional)",
    manualEntry: "Ingreso manual",
    patientOption: "{code} · {age} años · {region}",
    modelForInference: "Modelo para inferencia",
    activeSuffix: "· activo",
    ageLabel: "Edad (años)",
    sexLabel: "Sexo",
    sexOther: "Otro",
    regionLabel: "Región",
    bmiLabel: "IMC (kg/m²)",
    systolicLabel: "Presión sistólica",
    diastolicLabel: "Presión diastólica",
    cholesterolLabel: "Colesterol total",
    hdlLabel: "HDL",
    glucoseLabel: "Glucosa",
    smokingLabel: "Tabaquismo",
    smokingNever: "Nunca",
    smokingFormer: "Exfumador",
    smokingCurrent: "Fumador",
    activityLabel: "Actividad física (min/sem)",
    alcoholLabel: "Alcohol (unidades/sem)",
    pm25Label: "PM2.5 (µg/m³)",
    greenSpaceLabel: "Espacio verde (%)",
    stressLabel: "Estrés (1-10)",
    diabetes: "Diabetes",
    hypertension: "Hipertensión",
    familyHistory: "Antecedente familiar",
    urban: "Residencia urbana",
    resultDepends: "El resultado depende del modelo, del horizonte y de la calidad de los datos.",
    calculating: "Calculando…",
    calcRisk: "Calcular riesgo",
    resultEstimate: "Resultado de la estimación",
    modelFallback: "Modelo",
    risk: "Riesgo",
    toYears: "a {n} años",
    level: "Nivel",
    threshold: "Umbral operativo",
    explanationMethod: "Método de explicación",
    record: "Registro",
    unlinked: "Sin vincular",
    localExplanation: "Explicación local",
    localExplanationSubtitle: "Contribuciones sobre la probabilidad estimada; no implican causalidad.",
    variable: "Variable",
    value: "Valor",
    contribution: "Contribución",
    direction: "Dirección",
    directions: { aumenta: "aumenta", reduce: "reduce" } as Record<string, string>,
    explanationUnavailable: "Explicación no disponible para este modelo o registro.",
    attentionTitle: "Atención temporal",
    attentionSubtitle: "Peso asignado a cada visita por la red LSTM.",
    attentionWeight: "Peso de atención",
    awaitingTitle: "Esperando datos para estimar",
    awaitingMessage:
      "Complete el formulario y calcule el riesgo. El resultado incluirá probabilidad, nivel, umbral y explicación local.",
    demoThresholds: "Umbrales demo: bajo < {low} · alto ≥ {high}",
    batchTitle: "Predicción por lote",
    batchSubtitle:
      "Cargue un CSV con al menos las columnas age, sex, region, bmi, systolic_bp, cholesterol_total y glucose. Máximo 1.000 filas.",
    modelLabel: "Modelo",
    selectCsvFile: "Seleccione el archivo CSV",
    processingBatch: "Procesando lote…",
    processBatch: "Procesar lote",
    batchFootnote:
      "Las predicciones por lote no calculan explicaciones individuales para evitar tiempos de espera excesivos. Quedan registradas en el historial con su identificador de lote.",
    batchResult: "Resultado del lote",
    noBatch: "Aún no se ha procesado ningún lote.",
    records: "Registros",
    meanProbability: "Probabilidad media:",
    batch: "Lote",
    row: "Fila",
    probability: "Probabilidad",
    levelShort: "Nivel",
    regionShort: "Región",
    preview: "Vista previa de 40 de {n} registros.",
    recentPredictions: "Predicciones recientes",
    recentSubtitle: "Últimos resultados registrados en la plataforma.",
    recordsCount: "{n} registros",
    noHistory: "Todavía no hay predicciones registradas.",
    thDate: "Fecha",
    thPatient: "Paciente",
    thModel: "Modelo",
    thProbability: "Probabilidad",
    thLevel: "Nivel",
    thHorizon: "Horizonte",
    thMethod: "Método",
    years: "{n} años",
    patientModalTitle: "Ficha del paciente",
    patientModalDesc: "Valores precargados en el formulario de predicción.",
    close: "Cerrar",
    patientUnavailable: "Paciente no disponible.",
    code: "Código",
    patientAge: "Edad",
    patientSex: "Sexo",
    patientRegion: "Región",
    patientBmi: "IMC",
    bloodPressure: "PA",
    patientCholesterol: "Colesterol",
    patientGlucose: "Glucosa",
    patientSmoking: "Tabaquismo",
    patientDiabetes: "Diabetes",
    yes: "Sí",
    no: "No",
    smokingLabels: {
      nunca: "Nunca",
      exfumador: "Exfumador",
      fumador: "Fumador",
    } as Record<string, string>,
  },
  en: {
    loadError: "The prediction module could not be prepared.",
    selectModelError: "Select a ready model for inference.",
    predictionSaved: "Prediction calculated and recorded.",
    predictionError: "The prediction could not be calculated.",
    selectCsv: "Select a CSV file.",
    batchProcessed: "Batch processed: {n} records.",
    batchError: "The batch could not be processed.",
    loadingEngine: "Preparing inference engine…",
    eyebrow: "Inference",
    title: "Prediction & stratification",
    description:
      "Individual or batch estimation with the active model, a documented operating threshold, and local explanation of contributions.",
    noActiveModel: "No active model",
    demoNotice:
      "Research result; data provenance depends on the active model. It is not a diagnosis, does not prescribe treatment, and does not replace assessment by a healthcare professional.",
    noModelsTitle: "No ready models",
    noModelsMessage:
      "Train the models from the Machine Learning module. When finished, the best temporal AUC is activated automatically and you can generate predictions.",
    goModels: "Go to models",
    tabIndividual: "Individual prediction",
    tabBatch: "Batch prediction",
    tabHistory: "Recent history",
    recordTitle: "Record data",
    recordSubtitle: "You can start from an existing patient or enter values.",
    viewRecord: "View record",
    patientOptional: "Cohort patient (optional)",
    manualEntry: "Manual entry",
    patientOption: "{code} · {age} years · {region}",
    modelForInference: "Model for inference",
    activeSuffix: "· active",
    ageLabel: "Age (years)",
    sexLabel: "Sex",
    sexOther: "Other",
    regionLabel: "Region",
    bmiLabel: "BMI (kg/m²)",
    systolicLabel: "Systolic pressure",
    diastolicLabel: "Diastolic pressure",
    cholesterolLabel: "Total cholesterol",
    hdlLabel: "HDL",
    glucoseLabel: "Glucose",
    smokingLabel: "Smoking",
    smokingNever: "Never",
    smokingFormer: "Former smoker",
    smokingCurrent: "Smoker",
    activityLabel: "Physical activity (min/week)",
    alcoholLabel: "Alcohol (units/week)",
    pm25Label: "PM2.5 (µg/m³)",
    greenSpaceLabel: "Green space (%)",
    stressLabel: "Stress (1-10)",
    diabetes: "Diabetes",
    hypertension: "Hypertension",
    familyHistory: "Family history",
    urban: "Urban residence",
    resultDepends: "The result depends on the model, the horizon, and data quality.",
    calculating: "Calculating…",
    calcRisk: "Calculate risk",
    resultEstimate: "Estimation result",
    modelFallback: "Model",
    risk: "Risk",
    toYears: "at {n} years",
    level: "Level",
    threshold: "Operating threshold",
    explanationMethod: "Explanation method",
    record: "Record",
    unlinked: "Unlinked",
    localExplanation: "Local explanation",
    localExplanationSubtitle: "Contributions to the estimated probability; they do not imply causality.",
    variable: "Variable",
    value: "Value",
    contribution: "Contribution",
    direction: "Direction",
    directions: { aumenta: "increases", reduce: "reduces" } as Record<string, string>,
    explanationUnavailable: "Explanation not available for this model or record.",
    attentionTitle: "Temporal attention",
    attentionSubtitle: "Weight assigned to each visit by the LSTM network.",
    attentionWeight: "Attention weight",
    awaitingTitle: "Waiting for data to estimate",
    awaitingMessage:
      "Complete the form and calculate risk. The result will include probability, level, threshold, and local explanation.",
    demoThresholds: "Demo thresholds: low < {low} · high ≥ {high}",
    batchTitle: "Batch prediction",
    batchSubtitle:
      "Upload a CSV with at least the columns age, sex, region, bmi, systolic_bp, cholesterol_total, and glucose. Maximum 1,000 rows.",
    modelLabel: "Model",
    selectCsvFile: "Select the CSV file",
    processingBatch: "Processing batch…",
    processBatch: "Process batch",
    batchFootnote:
      "Batch predictions do not compute individual explanations to avoid excessive waiting times. They are recorded in history with their batch identifier.",
    batchResult: "Batch result",
    noBatch: "No batch has been processed yet.",
    records: "Records",
    meanProbability: "Mean probability:",
    batch: "Batch",
    row: "Row",
    probability: "Probability",
    levelShort: "Level",
    regionShort: "Region",
    preview: "Preview of 40 of {n} records.",
    recentPredictions: "Recent predictions",
    recentSubtitle: "Latest results recorded on the platform.",
    recordsCount: "{n} records",
    noHistory: "No predictions have been recorded yet.",
    thDate: "Date",
    thPatient: "Patient",
    thModel: "Model",
    thProbability: "Probability",
    thLevel: "Level",
    thHorizon: "Horizon",
    thMethod: "Method",
    years: "{n} years",
    patientModalTitle: "Patient record",
    patientModalDesc: "Values preloaded in the prediction form.",
    close: "Close",
    patientUnavailable: "Patient not available.",
    code: "Code",
    patientAge: "Age",
    patientSex: "Sex",
    patientRegion: "Region",
    patientBmi: "BMI",
    bloodPressure: "BP",
    patientCholesterol: "Cholesterol",
    patientGlucose: "Glucose",
    patientSmoking: "Smoking",
    patientDiabetes: "Diabetes",
    yes: "Yes",
    no: "No",
    smokingLabels: {
      nunca: "Never",
      exfumador: "Former smoker",
      fumador: "Smoker",
    } as Record<string, string>,
  },
};

export default function PredictionPage() {
  const { can } = useAuth();
  const { notify } = useToast();
  const tx = usePageMessages(M);
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<"individual" | "batch" | "history">("individual");
  const [models, setModels] = useState<ModelRun[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<Prediction | null>(null);
  const [history, setHistory] = useState<Prediction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [batchFile, setBatchFile] = useState<File | null>(null);
  const [batchModel, setBatchModel] = useState<string>("");
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchResult, setBatchResult] = useState<any>(null);
  const [patientDetailOpen, setPatientDetailOpen] = useState(false);
  const messagesRef = useRef(tx);
  messagesRef.current = tx;

  const readyModels = useMemo(() => models.filter((model) => model.status === "ready"), [models]);
  const activeModel = useMemo(() => readyModels.find((model) => model.is_active) ?? readyModels[0], [readyModels]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [modelList, patientList, historyData] = await Promise.all([
        api.get<{ items: ModelRun[] }>("/models" + buildQuery({ page_size: 60 })),
        api.get<{ items: Patient[] }>("/patients" + buildQuery({ page_size: 200 })),
        api.get<{ items: Prediction[] }>("/predictions" + buildQuery({ page_size: 12 })),
      ]);
      setModels(modelList.items);
      setPatients(patientList.items);
      setHistory(historyData.items);
      const firstReady = modelList.items.find((model) => model.status === "ready" && model.is_active)
        ?? modelList.items.find((model) => model.status === "ready");
      setForm((current) => ({
        ...current,
        model_run_id: current.model_run_id ?? firstReady?.id ?? null,
      }));
      setBatchModel((current) => current || String(firstReady?.id ?? ""));
    } catch (err) {
      setError(err instanceof Error ? err.message : messagesRef.current.loadError);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const patientId = Number(searchParams.get("patient_id"));
    if (!patientId) return;
    api
      .get<Patient>(`/patients/${patientId}`)
      .then((patient) => {
        setForm((current) => ({
          ...current,
          patient_id: patient.id,
          age: patient.age,
          sex: patient.sex,
          region: patient.region,
          urban: patient.urban,
          education: patient.education,
          income_level: patient.income_level,
          smoking: patient.smoking,
          physical_activity_min: patient.physical_activity_min,
          alcohol_units: patient.alcohol_units,
          bmi: patient.bmi,
          systolic_bp: patient.systolic_bp,
          diastolic_bp: patient.diastolic_bp,
          cholesterol_total: patient.cholesterol_total,
          hdl: patient.hdl,
          glucose: patient.glucose,
          diabetes: patient.diabetes,
          hypertension: patient.hypertension,
          family_history: patient.family_history,
          pm25: patient.pm25,
          green_space: patient.green_space,
          stress_level: patient.stress_level,
        }));
        setTab("individual");
      })
      .catch(() => undefined);
  }, [searchParams]);

  const selectPatient = (value: string) => {
    const id = value ? Number(value) : null;
    if (!id) {
      setForm((current) => ({ ...current, patient_id: null }));
      return;
    }
    const patient = patients.find((item) => item.id === id);
    if (!patient) return;
    setForm((current) => ({
      ...current,
      patient_id: patient.id,
      age: patient.age,
      sex: patient.sex,
      region: patient.region,
      urban: patient.urban,
      education: patient.education,
      income_level: patient.income_level,
      smoking: patient.smoking,
      physical_activity_min: patient.physical_activity_min,
      alcohol_units: patient.alcohol_units,
      bmi: patient.bmi,
      systolic_bp: patient.systolic_bp,
      diastolic_bp: patient.diastolic_bp,
      cholesterol_total: patient.cholesterol_total,
      hdl: patient.hdl,
      glucose: patient.glucose,
      diabetes: patient.diabetes,
      hypertension: patient.hypertension,
      family_history: patient.family_history,
      pm25: patient.pm25,
      green_space: patient.green_space,
      stress_level: patient.stress_level,
    }));
  };

  const update = (key: keyof FormState, value: string | number | boolean | null) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.model_run_id) {
      notify(tx.selectModelError, "error");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const prediction = await api.post<Prediction>("/predictions", {
        ...form,
        persist: true,
        explain: true,
      });
      setResult(prediction);
      notify(tx.predictionSaved, "success");
      const updated = await api.get<{ items: Prediction[] }>("/predictions" + buildQuery({ page_size: 12 }));
      setHistory(updated.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : tx.predictionError);
    } finally {
      setSubmitting(false);
    }
  };

  const submitBatch = async (event: FormEvent) => {
    event.preventDefault();
    if (!batchFile) {
      notify(tx.selectCsv, "error");
      return;
    }
    setBatchBusy(true);
    try {
      const body = new FormData();
      body.append("file", batchFile);
      if (batchModel) body.append("model_run_id", batchModel);
      const data = await api.post<any>("/predictions/batch", body);
      setBatchResult(data);
      notify(tx.batchProcessed.replace("{n}", String(data.total)), "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : tx.batchError, "error");
    } finally {
      setBatchBusy(false);
    }
  };

  if (loading) return <PageLoading label={tx.loadingEngine} />;

  const noModels = readyModels.length === 0;
  const factors = result?.explanation?.factors ?? [];
  const factorData = factors.map((factor) => ({
    name: factor.label,
    contribution: factor.contribution,
    fill: factor.contribution >= 0 ? "#c53030" : "#2f855a",
  }));
  const gaugeValue = result ? Math.round(result.probability * 1000) / 10 : 0;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={tx.eyebrow}
        title={tx.title}
        description={tx.description}
        actions={
          activeModel ? (
            <Badge tone="success">
              <BrainCircuit className="h-3 w-3" /> {activeModel.name}
            </Badge>
          ) : (
            <Badge tone="warning">{tx.noActiveModel}</Badge>
          )
        }
      />

      <DemoNotice>{tx.demoNotice}</DemoNotice>

      {error && <ErrorBanner message={error} onRetry={load} />}

      {noModels ? (
        <div className="card flex flex-col items-center px-6 py-14 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <AlertTriangle className="h-7 w-7" />
          </span>
          <h2 className="mt-3 text-lg font-bold text-ink">{tx.noModelsTitle}</h2>
          <p className="mt-1 max-w-md text-sm text-slate-500">{tx.noModelsMessage}</p>
          <Link to="/models" className="btn-accent mt-5">
            {tx.goModels} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {([
              ["individual", tx.tabIndividual],
              ["batch", tx.tabBatch],
              ["history", tx.tabHistory],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={
                  tab === key
                    ? "rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white"
                    : "rounded-lg border border-slate-200 bg-surface px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                }
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "individual" && (
            <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
              <form onSubmit={submit} className="card p-5">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-ink">{tx.recordTitle}</h2>
                    <p className="text-xs text-slate-500">{tx.recordSubtitle}</p>
                  </div>
                  {form.patient_id && (
                    <button type="button" className="link text-[11px]" onClick={() => setPatientDetailOpen(true)}>
                      {tx.viewRecord}
                    </button>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={tx.patientOptional}>
                      <select className="input" value={form.patient_id ?? ""} onChange={(event) => selectPatient(event.target.value)}>
                        <option value="">{tx.manualEntry}</option>
                        {patients.map((patient) => (
                          <option key={patient.id} value={patient.id}>
                            {tx.patientOption
                              .replace("{code}", patient.code)
                              .replace("{age}", String(patient.age))
                              .replace("{region}", patient.region)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label={tx.modelForInference}>
                      <select
                        className="input"
                        value={form.model_run_id ?? ""}
                        onChange={(event) => update("model_run_id", event.target.value ? Number(event.target.value) : null)}
                        required
                      >
                        {readyModels.map((model) => (
                          <option key={model.id} value={model.id}>
                            {model.name} {model.is_active ? tx.activeSuffix : ""}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label={tx.ageLabel}>
                      <input type="number" className="input" value={form.age} onChange={(e) => update("age", Number(e.target.value))} required />
                    </Field>
                    <Field label={tx.sexLabel}>
                      <select className="input" value={form.sex} onChange={(e) => update("sex", e.target.value)}>
                        <option value="F">F</option>
                        <option value="M">M</option>
                        <option value="Otro">{tx.sexOther}</option>
                      </select>
                    </Field>
                    <Field label={tx.regionLabel}>
                      <select className="input" value={form.region} onChange={(e) => update("region", e.target.value)}>
                        {["Bogotá D.C.", "Antioquia", "Valle del Cauca", "Atlántico", "Santander", "Cundinamarca", "Bolívar", "Nariño", "Tolima", "Cauca", "Meta", "La Guajira"].map((region) => (
                          <option key={region} value={region}>
                            {region}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label={tx.bmiLabel}>
                      <input type="number" step="0.1" className="input" value={form.bmi} onChange={(e) => update("bmi", Number(e.target.value))} required />
                    </Field>
                    <Field label={tx.systolicLabel}>
                      <input type="number" className="input" value={form.systolic_bp} onChange={(e) => update("systolic_bp", Number(e.target.value))} required />
                    </Field>
                    <Field label={tx.diastolicLabel}>
                      <input type="number" className="input" value={form.diastolic_bp} onChange={(e) => update("diastolic_bp", Number(e.target.value))} />
                    </Field>
                    <Field label={tx.cholesterolLabel}>
                      <input type="number" step="0.1" className="input" value={form.cholesterol_total} onChange={(e) => update("cholesterol_total", Number(e.target.value))} required />
                    </Field>
                    <Field label={tx.hdlLabel}>
                      <input type="number" step="0.1" className="input" value={form.hdl} onChange={(e) => update("hdl", Number(e.target.value))} />
                    </Field>
                    <Field label={tx.glucoseLabel}>
                      <input type="number" step="0.1" className="input" value={form.glucose} onChange={(e) => update("glucose", Number(e.target.value))} required />
                    </Field>
                    <Field label={tx.smokingLabel}>
                      <select className="input" value={form.smoking} onChange={(e) => update("smoking", e.target.value)}>
                        <option value="nunca">{tx.smokingNever}</option>
                        <option value="exfumador">{tx.smokingFormer}</option>
                        <option value="fumador">{tx.smokingCurrent}</option>
                      </select>
                    </Field>
                    <Field label={tx.activityLabel}>
                      <input type="number" className="input" value={form.physical_activity_min} onChange={(e) => update("physical_activity_min", Number(e.target.value))} />
                    </Field>
                    <Field label={tx.alcoholLabel}>
                      <input type="number" step="0.1" className="input" value={form.alcohol_units} onChange={(e) => update("alcohol_units", Number(e.target.value))} />
                    </Field>
                    <Field label={tx.pm25Label}>
                      <input type="number" step="0.1" className="input" value={form.pm25} onChange={(e) => update("pm25", Number(e.target.value))} />
                    </Field>
                    <Field label={tx.greenSpaceLabel}>
                      <input type="number" step="0.1" className="input" value={form.green_space} onChange={(e) => update("green_space", Number(e.target.value))} />
                    </Field>
                    <Field label={tx.stressLabel}>
                      <input type="number" className="input" value={form.stress_level} onChange={(e) => update("stress_level", Number(e.target.value))} />
                    </Field>
                  </div>

                  <div className="flex flex-wrap gap-5 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={form.diabetes} onChange={(e) => update("diabetes", e.target.checked)} />
                      {tx.diabetes}
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={form.hypertension} onChange={(e) => update("hypertension", e.target.checked)} />
                      {tx.hypertension}
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={form.family_history} onChange={(e) => update("family_history", e.target.checked)} />
                      {tx.familyHistory}
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={form.urban} onChange={(e) => update("urban", e.target.checked)} />
                      {tx.urban}
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                    <p className="text-[10px] leading-relaxed text-slate-400">{tx.resultDepends}</p>
                    <button className="btn-accent" type="submit" disabled={submitting || !can("predictions", "write")}>
                      {submitting ? <Spinner className="h-4 w-4 text-white" /> : <Sparkles className="h-4 w-4" />}
                      {submitting ? tx.calculating : tx.calcRisk}
                    </button>
                  </div>
                </div>
              </form>

              <div className="space-y-4">
                {result ? (
                  <>
                    <section className="card overflow-hidden">
                      <div className="border-b border-slate-100 bg-navy-900 px-5 py-4 text-white">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-navy-300">
                              {tx.resultEstimate}
                            </p>
                            <p className="mt-0.5 text-xs text-navy-200">{result.model?.name ?? tx.modelFallback}</p>
                          </div>
                          <RiskBadge level={result.risk_level} />
                        </div>
                      </div>
                      <div className="grid gap-2 p-5 sm:grid-cols-[180px_1fr] sm:items-center">
                        <div className="relative h-40">
                          <ResponsiveContainer width="100%" height="100%">
                            <RadialBarChart
                              data={[{ name: tx.risk, value: gaugeValue, fill: riskColor(result.risk_level) }]}
                              innerRadius="72%"
                              outerRadius="100%"
                              startAngle={210}
                              endAngle={-30}
                            >
                              <RadialBar dataKey="value" cornerRadius={8} background={{ fill: "#eef3f9" }} />
                            </RadialBarChart>
                          </ResponsiveContainer>
                          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-4">
                            <p className="text-3xl font-bold text-ink">{formatPct(result.probability)}</p>
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              {tx.toYears.replace("{n}", String(result.horizon_years))}
                            </p>
                          </div>
                        </div>
                        <div className="space-y-2 text-xs">
                          <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                            <span className="text-slate-500">{tx.level}</span>
                            <span className="font-bold text-ink">{riskLabel(result.risk_level)}</span>
                          </div>
                          <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                            <span className="text-slate-500">{tx.threshold}</span>
                            <span className="font-semibold">{result.threshold === null ? "—" : formatPct(result.threshold)}</span>
                          </div>
                          <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                            <span className="text-slate-500">{tx.explanationMethod}</span>
                            <span className="font-semibold">{result.explanation?.method ?? "—"}</span>
                          </div>
                          <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                            <span className="text-slate-500">{tx.record}</span>
                            <span className="font-semibold">
                              {result.patient_id ? `#${result.patient_id}` : tx.unlinked}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="mx-5 mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[10px] leading-relaxed text-amber-900">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        {result.disclaimer}
                      </div>
                    </section>

                    <section className="card">
                      <div className="card-header">
                        <div>
                          <h2 className="text-sm font-bold text-ink">{tx.localExplanation}</h2>
                          <p className="text-xs text-slate-500">{tx.localExplanationSubtitle}</p>
                        </div>
                        <Badge tone="info">{result.explanation?.method ?? "—"}</Badge>
                      </div>
                      {factorData.length > 0 ? (
                        <>
                          <div className="h-56 px-2 pt-2">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={factorData} margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e6edf6" vertical={false} />
                                <XAxis dataKey="name" tick={{ fontSize: 8 }} interval={0} angle={-18} height={50} textAnchor="end" tickLine={false} axisLine={false} />
                                <YAxis tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                                <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                                <ReferenceLine y={0} stroke="#94a3b8" />
                                <Bar dataKey="contribution" name={tx.contribution} radius={[3, 3, 0, 0]}>
                                  {factorData.map((entry) => (
                                    <Cell key={entry.name} fill={entry.fill} />
                                  ))}
                                </Bar>
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                          <div className="table-wrap border-t border-slate-100">
                            <table className="data-table">
                              <thead>
                                <tr>
                                  <th>{tx.variable}</th>
                                  <th>{tx.value}</th>
                                  <th>{tx.contribution}</th>
                                  <th>{tx.direction}</th>
                                </tr>
                              </thead>
                              <tbody>
                                {factors.map((factor) => (
                                  <tr key={factor.feature}>
                                    <td className="font-medium">{factor.label}</td>
                                    <td>{factor.value === null || factor.value === undefined ? "—" : String(factor.value)}</td>
                                    <td className={factor.contribution >= 0 ? "font-semibold text-red-600" : "font-semibold text-emerald-600"}>
                                      {factor.contribution >= 0 ? "+" : ""}
                                      {factor.contribution.toFixed(4)}
                                    </td>
                                    <td className="capitalize">{tx.directions[factor.direction] ?? factor.direction}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      ) : (
                        <p className="px-5 py-6 text-sm text-slate-500">
                          {tx.explanationUnavailable}
                          {result.explanation?.error && (
                            <span className="mt-1 block text-[10px] text-slate-400">{result.explanation.error}</span>
                          )}
                        </p>
                      )}
                    </section>

                    {result.explanation?.attention && result.explanation.attention.length > 0 && (
                      <section className="card">
                        <div className="card-header">
                          <div>
                            <h2 className="text-sm font-bold text-ink">{tx.attentionTitle}</h2>
                            <p className="text-xs text-slate-500">{tx.attentionSubtitle}</p>
                          </div>
                        </div>
                        <div className="h-44 px-3 py-3">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={result.explanation.attention} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#e6edf6" vertical={false} />
                              <XAxis dataKey="visit" tickFormatter={(value) => `V${value}`} tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                              <YAxis tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                              <Bar dataKey="weight" name={tx.attentionWeight} fill="#3b96f6" radius={[3, 3, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </section>
                    )}
                  </>
                ) : (
                  <section className="card flex min-h-[420px] flex-col items-center justify-center px-6 py-10 text-center">
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-50 text-accent-700">
                      <Gauge className="h-7 w-7" />
                    </span>
                    <h2 className="mt-3 text-sm font-bold text-ink">{tx.awaitingTitle}</h2>
                    <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">{tx.awaitingMessage}</p>
                    <div className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-[10px] text-slate-500">
                      {tx.demoThresholds
                        .replace("{low}", formatPct(activeModel?.risk_thresholds?.low_max ?? 0.1))
                        .replace("{high}", formatPct(activeModel?.risk_thresholds?.high_min ?? 0.25))}
                    </div>
                  </section>
                )}
              </div>
            </div>
          )}

          {tab === "batch" && (
            <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
              <form onSubmit={submitBatch} className="card p-5">
                <h2 className="text-sm font-bold text-ink">{tx.batchTitle}</h2>
                <p className="mt-1 text-xs text-slate-500">{tx.batchSubtitle}</p>
                <div className="mt-4 space-y-3">
                  <Field label={tx.modelLabel}>
                    <select className="input" value={batchModel} onChange={(event) => setBatchModel(event.target.value)}>
                      {readyModels.map((model) => (
                        <option key={model.id} value={model.id}>
                          {model.name} {model.is_active ? tx.activeSuffix : ""}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-4 py-8 text-center">
                    <UploadCloud className="mx-auto h-8 w-8 text-slate-400" />
                    <p className="mt-2 text-sm font-semibold text-ink">
                      {batchFile ? batchFile.name : tx.selectCsvFile}
                    </p>
                    <input
                      type="file"
                      accept=".csv"
                      className="mt-3 block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-navy-900 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"
                      onChange={(event) => setBatchFile(event.target.files?.[0] ?? null)}
                    />
                  </div>
                  <button className="btn-accent w-full" type="submit" disabled={batchBusy}>
                    {batchBusy ? <Spinner className="h-4 w-4 text-white" /> : <FileUp className="h-4 w-4" />}
                    {batchBusy ? tx.processingBatch : tx.processBatch}
                  </button>
                  <p className="text-[10px] leading-relaxed text-slate-400">{tx.batchFootnote}</p>
                </div>
              </form>

              <section className="card p-5">
                <h2 className="text-sm font-bold text-ink">{tx.batchResult}</h2>
                {!batchResult ? (
                  <div className="flex min-h-[320px] flex-col items-center justify-center text-center">
                    <BarChart3 className="h-9 w-9 text-slate-300" />
                    <p className="mt-2 text-sm text-slate-500">{tx.noBatch}</p>
                  </div>
                ) : (
                  <div className="mt-3 space-y-4">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {[
                        [tx.records, batchResult.total],
                        [riskLabel("bajo"), batchResult.distribution?.bajo ?? 0],
                        [riskLabel("moderado"), batchResult.distribution?.moderado ?? 0],
                        [riskLabel("alto"), batchResult.distribution?.alto ?? 0],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                          <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
                          <p className="mt-0.5 text-lg font-bold text-ink">{value}</p>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      {tx.meanProbability} <strong>{formatPct(batchResult.mean_probability)}</strong> · {tx.batch}{" "}
                      <span className="font-mono text-[10px]">{batchResult.batch_id}</span>
                    </div>
                    <div className="table-wrap max-h-72 overflow-y-auto rounded-lg border border-slate-100">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>{tx.row}</th>
                            <th>{tx.probability}</th>
                            <th>{tx.levelShort}</th>
                            <th>{tx.regionShort}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {batchResult.preview?.slice(0, 40).map((row: any) => (
                            <tr key={row.row}>
                              <td>{row.row}</td>
                              <td>{formatPct(row.probability)}</td>
                              <td><RiskBadge level={row.risk_level} /></td>
                              <td>{row.input?.region ?? "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {batchResult.preview?.length > 40 && (
                      <p className="text-[10px] text-slate-400">{tx.preview.replace("{n}", String(batchResult.total))}</p>
                    )}
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === "history" && (
            <section className="card">
              <div className="card-header">
                <div>
                  <h2 className="text-sm font-bold text-ink">{tx.recentPredictions}</h2>
                  <p className="text-xs text-slate-500">{tx.recentSubtitle}</p>
                </div>
                <Badge tone="info">{tx.recordsCount.replace("{n}", String(history.length))}</Badge>
              </div>
              {history.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-slate-500">{tx.noHistory}</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{tx.thDate}</th>
                        <th>{tx.thPatient}</th>
                        <th>{tx.thModel}</th>
                        <th>{tx.thProbability}</th>
                        <th>{tx.thLevel}</th>
                        <th>{tx.thHorizon}</th>
                        <th>{tx.thMethod}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((item) => (
                        <tr key={item.id}>
                          <td>{formatDate(item.created_at)}</td>
                          <td>{item.patient_id ? `#${item.patient_id}` : "—"}</td>
                          <td className="text-[11px]">{item.model?.name ?? `#${item.model_run_id}`}</td>
                          <td className="font-semibold">{formatPct(item.probability)}</td>
                          <td><RiskBadge level={item.risk_level} /></td>
                          <td>{tx.years.replace("{n}", String(item.horizon_years))}</td>
                          <td className="text-[10px] text-slate-500">{item.explanation_method}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}

      <Modal
        open={patientDetailOpen}
        onClose={() => setPatientDetailOpen(false)}
        title={tx.patientModalTitle}
        description={tx.patientModalDesc}
        size="md"
        footer={
          <button className="btn-primary" onClick={() => setPatientDetailOpen(false)}>
            {tx.close}
          </button>
        }
      >
        {(() => {
          const patient = patients.find((item) => item.id === form.patient_id);
          if (!patient) return <p className="text-sm text-slate-500">{tx.patientUnavailable}</p>;
          return (
            <div className="grid grid-cols-2 gap-2 text-sm">
              {[
                [tx.code, patient.code],
                [tx.patientAge, tx.years.replace("{n}", String(patient.age))],
                [tx.patientSex, patient.sex === "Otro" ? tx.sexOther : patient.sex],
                [tx.patientRegion, patient.region],
                [tx.patientBmi, `${patient.bmi} kg/m²`],
                [tx.bloodPressure, `${patient.systolic_bp}/${patient.diastolic_bp}`],
                [tx.patientCholesterol, `${patient.cholesterol_total} mg/dL`],
                [tx.patientGlucose, `${patient.glucose} mg/dL`],
                [tx.patientSmoking, tx.smokingLabels[patient.smoking] ?? patient.smoking],
                [tx.patientDiabetes, patient.diabetes ? tx.yes : tx.no],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-slate-50 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p>
                  <p className="font-semibold capitalize text-ink">{value}</p>
                </div>
              ))}
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
