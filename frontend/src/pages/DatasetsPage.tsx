import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Layers,
  Plus,
  UploadCloud,
} from "lucide-react";
import { api, downloadFile } from "../lib/api";
import type { Dataset } from "../lib/types";
import { formatDate, formatNumber } from "../lib/format";
import { usePageMessages, useI18n } from "../i18n/I18nContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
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

interface Variable {
  name: string;
  label: string | null;
  dtype: string;
  unit: string | null;
  description: string | null;
  missing_count: number;
  missing_pct: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  unique: number;
}

interface PublicDataset {
  key: string;
  name: string;
  source: string;
  description: string;
  expected_rows: number;
  downloaded: boolean;
}

const M = {
  es: {
    eyebrow: "Datos",
    title: "Datasets y calidad",
    description:
      "Registro, validación y trazabilidad de las fuentes de datos. Cada carga calcula checksum, valores faltantes, duplicados y perfil de variables.",
    uploadDataset: "Cargar dataset",
    demoNoticeBefore: "El dataset base es una cohorte ",
    demoNoticeStrong: "generada",
    demoNoticeAfter:
      " para demostración, de 1.200 registros con semilla fija. No proviene de historias clínicas ni de encuestas reales.",
    loadingDatasets: "Cargando datasets…",
    emptyTitle: "Sin datasets registrados",
    emptyMessage:
      "Cargue un archivo CSV/XLSX con el esquema requerido o genere la cohorte de demostración.",
    generateDemo: "Generar dataset demo",
    errorLoad: "No se pudieron cargar los datasets.",
    demoLabel: "Demo",
    noDescription: "Sin descripción.",
    rows: "Filas",
    columns: "Columnas",
    missing: "Faltantes",
    duplicates: "Duplicados",
    explore: "Explorar",
    downloadCsv: "Descargar CSV",
    expectedSchema: "Esquema esperado para cargas",
    expectedSchemaDesc:
      "Se requieren variables clínicas, conductuales, ambientales y el desenlace de seguimiento. Consulte el diccionario completo en Documentación.",
    ensureDemo: "Asegurar dataset demo",
    schemaFields: [
      "age, sex, region",
      "bmi, systolic_bp, diastolic_bp",
      "cholesterol_total, hdl, glucose",
      "smoking, physical_activity_min",
      "diabetes, hypertension, family_history",
      "pm25, green_space, stress_level",
      "event, followup_years",
      "cohort_year (opcional)",
    ],
    dataset: "Dataset",
    rowsLower: "filas",
    columnsLower: "columnas",
    close: "Cerrar",
    tabDictionary: "Diccionario",
    tabQuality: "Calidad",
    tabPreview: "Vista previa",
    loadingInfo: "Cargando información…",
    colVariable: "Variable",
    colType: "Tipo",
    colMissing: "Faltantes",
    colRange: "Rango",
    colMean: "Media",
    colUnique: "Únicos",
    outcomeDistribution: "Distribución del desenlace",
    prevalenceObserved: "Prevalencia observada:",
    prevalenceDetail:
      "({pos} eventos / {neg} sin evento). Los eventos tardíos y las censuras se tratan en el motor de supervivencia.",
    colVariableMissing: "Variable con faltantes",
    colCount: "Cantidad",
    colPercentage: "Porcentaje",
    checksumLabel: "Checksum SHA-256:",
    previewTruncated: "Se muestran 14 de {n} columnas. Descargue el CSV para el detalle completo.",
    uploadTitle: "Cargar dataset",
    uploadDescription:
      "Formatos admitidos: CSV (UTF-8/Latin-1) y XLSX, hasta 60 MB y mínimo 50 registros.",
    cancel: "Cancelar",
    validating: "Validando…",
    uploadValidate: "Cargar y validar",
    selectFile: "Seleccione un archivo CSV o XLSX",
    schemaValidated: "El esquema se valida antes de guardar.",
    nameLabel: "Nombre del dataset",
    sourceLabel: "Fuente",
    licenseLabel: "Licencia",
    isDemoLabel: "¿Es de demostración?",
    no: "No",
    yesDemo: "Sí (demostración)",
    descriptionLabel: "Descripción",
    descriptionHint: "Documente procedencia, periodo y cualquier limitación conocida.",
    privacyNote:
      "No cargue datos personales identificables. Use seudónimos y conserve la llave de reidentificación fuera de la plataforma.",
    defaultSource: "Carga manual",
    defaultLicense: "No especificada",
    notifyDemoReady: "Dataset de demostración disponible.",
    notifyDemoError: "No se pudo crear el dataset demo.",
    publicDatasetsTitle: "Datasets públicos disponibles",
    publicDatasetsDescription:
      "Registre Framingham para incorporarlo al catálogo. Después deberá seleccionarlo y entrenar un modelo desde Modelos; registrarlo no cambia el modelo activo.",
    registerPublicDataset: "Registrar dataset",
    publicDatasetRegistered: "Ya está registrado",
    publicDatasetReadOnly: "Solicite permiso para registrar datasets.",
    publicDatasetCached: "Archivo fuente disponible en el servidor",
    publicDatasetRows: "{n} registros esperados",
    publicDatasetLoadError: "No se pudo cargar el catálogo de datasets públicos.",
    notifyPublicRegistered: "Dataset público registrado y listo para entrenamiento.",
    notifyPublicRegisterError: "No se pudo registrar el dataset público.",
    notifySelectFile: "Seleccione un archivo CSV o XLSX.",
    notifyUploaded: "Dataset cargado y validado.",
    notifyUploadError: "No se pudo cargar el dataset.",
    notifyDetailError: "No se pudo cargar el detalle.",
  },
  en: {
    eyebrow: "Data",
    title: "Datasets and quality",
    description:
      "Registration, validation and traceability of data sources. Each upload computes a checksum, missing values, duplicates and variable profile.",
    uploadDataset: "Upload dataset",
    demoNoticeBefore: "The base dataset is a cohort ",
    demoNoticeStrong: "generated",
    demoNoticeAfter:
      " for demonstration, with 1,200 records and a fixed seed. It does not come from medical records or real surveys.",
    loadingDatasets: "Loading datasets…",
    emptyTitle: "No datasets registered",
    emptyMessage:
      "Upload a CSV/XLSX file with the required schema or generate the demonstration cohort.",
    generateDemo: "Generate demo dataset",
    errorLoad: "Datasets could not be loaded.",
    demoLabel: "Demo",
    noDescription: "No description.",
    rows: "Rows",
    columns: "Columns",
    missing: "Missing",
    duplicates: "Duplicates",
    explore: "Explore",
    downloadCsv: "Download CSV",
    expectedSchema: "Expected schema for uploads",
    expectedSchemaDesc:
      "Clinical, behavioral, environmental and follow-up outcome variables are required. See the full dictionary in Documentation.",
    ensureDemo: "Ensure demo dataset",
    schemaFields: [
      "age, sex, region",
      "bmi, systolic_bp, diastolic_bp",
      "cholesterol_total, hdl, glucose",
      "smoking, physical_activity_min",
      "diabetes, hypertension, family_history",
      "pm25, green_space, stress_level",
      "event, followup_years",
      "cohort_year (optional)",
    ],
    dataset: "Dataset",
    rowsLower: "rows",
    columnsLower: "columns",
    close: "Close",
    tabDictionary: "Dictionary",
    tabQuality: "Quality",
    tabPreview: "Preview",
    loadingInfo: "Loading information…",
    colVariable: "Variable",
    colType: "Type",
    colMissing: "Missing",
    colRange: "Range",
    colMean: "Mean",
    colUnique: "Unique",
    outcomeDistribution: "Outcome distribution",
    prevalenceObserved: "Observed prevalence:",
    prevalenceDetail:
      "({pos} events / {neg} without event). Late events and censoring are handled by the survival engine.",
    colVariableMissing: "Variable with missing values",
    colCount: "Count",
    colPercentage: "Percentage",
    checksumLabel: "SHA-256 checksum:",
    previewTruncated: "Showing 14 of {n} columns. Download the CSV for full detail.",
    uploadTitle: "Upload dataset",
    uploadDescription:
      "Supported formats: CSV (UTF-8/Latin-1) and XLSX, up to 60 MB and at least 50 records.",
    cancel: "Cancel",
    validating: "Validating…",
    uploadValidate: "Upload and validate",
    selectFile: "Select a CSV or XLSX file",
    schemaValidated: "The schema is validated before saving.",
    nameLabel: "Dataset name",
    sourceLabel: "Source",
    licenseLabel: "License",
    isDemoLabel: "Is it a demo dataset?",
    no: "No",
    yesDemo: "Yes (demonstration)",
    descriptionLabel: "Description",
    descriptionHint: "Document provenance, period and any known limitation.",
    privacyNote:
      "Do not upload personally identifiable data. Use pseudonyms and keep the re-identification key outside the platform.",
    defaultSource: "Manual upload",
    defaultLicense: "Unspecified",
    notifyDemoReady: "Demo dataset available.",
    notifyDemoError: "The demo dataset could not be created.",
    publicDatasetsTitle: "Available public datasets",
    publicDatasetsDescription:
      "Register Framingham to add it to the catalogue. Then select it and train a model from Models; registration does not change the active model.",
    registerPublicDataset: "Register dataset",
    publicDatasetRegistered: "Already registered",
    publicDatasetReadOnly: "Request permission to register datasets.",
    publicDatasetCached: "Source file is available on the server",
    publicDatasetRows: "{n} expected records",
    publicDatasetLoadError: "The public dataset catalogue could not be loaded.",
    notifyPublicRegistered: "Public dataset registered and ready for training.",
    notifyPublicRegisterError: "The public dataset could not be registered.",
    notifySelectFile: "Select a CSV or XLSX file.",
    notifyUploaded: "Dataset uploaded and validated.",
    notifyUploadError: "The dataset could not be uploaded.",
    notifyDetailError: "Details could not be loaded.",
  },
};

const STATUS_LABELS: Record<string, { es: string; en: string }> = {
  ready: { es: "Listo", en: "Ready" },
  processing: { es: "Procesando", en: "Processing" },
  error: { es: "Error", en: "Error" },
};

export default function DatasetsPage() {
  const tx = usePageMessages(M);
  const { lang } = useI18n();
  const { can } = useAuth();
  const { notify } = useToast();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [publicDatasets, setPublicDatasets] = useState<PublicDataset[]>([]);
  const [publicLoadError, setPublicLoadError] = useState("");
  const [registeringPublic, setRegisteringPublic] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<Dataset | null>(null);
  const [variables, setVariables] = useState<Variable[]>([]);
  const [preview, setPreview] = useState<{ columns: string[]; rows: Record<string, unknown>[] } | null>(null);
  const [tab, setTab] = useState<"variables" | "quality" | "preview">("variables");
  const [detailLoading, setDetailLoading] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState({
    name: "",
    source: tx.defaultSource,
    license: tx.defaultLicense,
    description: "",
    is_demo: false,
  });

  const statusLabel = (value: string) => STATUS_LABELS[value]?.[lang] ?? value;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setDatasets(await api.get<Dataset[]>("/datasets"));
    } catch (err) {
      setError(err instanceof Error ? err.message : tx.errorLoad);
      setLoading(false);
      return;
    }
    try {
      setPublicDatasets(await api.get<PublicDataset[]>("/public-datasets"));
      setPublicLoadError("");
    } catch (err) {
      setPublicLoadError(err instanceof Error ? err.message : tx.publicDatasetLoadError);
    }
    setLoading(false);
  }, [tx.errorLoad, tx.publicDatasetLoadError]);

  useEffect(() => {
    load();
  }, [load]);

  const loadDetail = async (dataset: Dataset, nextTab = tab) => {
    setDetail(dataset);
    setTab(nextTab);
    if (nextTab === "variables" && variables.length && dataset.id === detail?.id) return;
    setDetailLoading(true);
    try {
      if (nextTab === "variables") {
        setVariables(await api.get<Variable[]>(`/datasets/${dataset.id}/variables`));
      }
      if (nextTab === "preview") {
        setPreview(await api.get<{ columns: string[]; rows: Record<string, unknown>[] }>(`/datasets/${dataset.id}/preview?limit=20`));
      }
      if (nextTab === "quality") {
        const full = await api.get<Dataset & { quality: Record<string, any> }>(`/datasets/${dataset.id}`);
        setDetail(full);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : tx.notifyDetailError, "error");
    } finally {
      setDetailLoading(false);
    }
  };

  const switchTab = (next: "variables" | "quality" | "preview") => {
    if (!detail) return;
    if (next === "variables" && variables.length) {
      setTab(next);
      return;
    }
    if (next === "preview" && preview) {
      setTab(next);
      return;
    }
    loadDetail(detail, next);
  };

  const ensureDemo = async () => {
    try {
      await api.post("/datasets/demo");
      notify(tx.notifyDemoReady, "success");
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : tx.notifyDemoError, "error");
    }
  };

  const registerPublicDataset = async (dataset: PublicDataset) => {
    setRegisteringPublic(dataset.key);
    try {
      await api.post<Dataset>(`/public-datasets/${dataset.key}/register`);
      notify(tx.notifyPublicRegistered, "success");
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : tx.notifyPublicRegisterError, "error");
    } finally {
      setRegisteringPublic(null);
    }
  };

  const upload = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) {
      notify(tx.notifySelectFile, "error");
      return;
    }
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("name", meta.name);
      body.append("source", meta.source);
      body.append("license", meta.license);
      body.append("description", meta.description);
      body.append("is_demo", String(meta.is_demo));
      await api.post("/datasets/upload", body);
      notify(tx.notifyUploaded, "success");
      setUploadOpen(false);
      setFile(null);
      setMeta({
        name: "",
        source: tx.defaultSource,
        license: tx.defaultLicense,
        description: "",
        is_demo: false,
      });
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : tx.notifyUploadError, "error");
    } finally {
      setUploading(false);
    }
  };

  const quality = (detail?.quality ?? {}) as Record<string, any>;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={tx.eyebrow}
        title={tx.title}
        description={tx.description}
        actions={
          can("datasets", "write") ? (
            <button className="btn-accent" onClick={() => setUploadOpen(true)}>
              <UploadCloud className="h-4 w-4" />
              {tx.uploadDataset}
            </button>
          ) : undefined
        }
      />

      <DemoNotice>
        {tx.demoNoticeBefore}
        <strong>{tx.demoNoticeStrong}</strong>
        {tx.demoNoticeAfter}
      </DemoNotice>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {publicLoadError && <ErrorBanner message={publicLoadError} onRetry={load} />}

      {publicDatasets.length > 0 && (
        <section className="card p-5">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-ink">{tx.publicDatasetsTitle}</h2>
            <p className="mt-1 text-xs text-slate-500">{tx.publicDatasetsDescription}</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {publicDatasets.map((publicDataset) => {
              const isRegistered = datasets.some((dataset) => dataset.name === publicDataset.name);
              return (
                <article key={publicDataset.key} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <Database className="mt-0.5 h-4 w-4 shrink-0 text-accent-700" />
                      <div>
                        <h3 className="text-xs font-bold text-ink">{publicDataset.name}</h3>
                        <p className="mt-1 text-[10px] text-slate-500">{publicDataset.source}</p>
                      </div>
                    </div>
                    {isRegistered && <Badge tone="success">{tx.publicDatasetRegistered}</Badge>}
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-600">{publicDataset.description}</p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="neutral">
                        {tx.publicDatasetRows.replace("{n}", formatNumber(publicDataset.expected_rows))}
                      </Badge>
                      {publicDataset.downloaded && <Badge tone="info">{tx.publicDatasetCached}</Badge>}
                    </div>
                    {can("datasets", "write") ? (
                      <button
                        type="button"
                        className="btn-ghost"
                        disabled={isRegistered || registeringPublic === publicDataset.key}
                        onClick={() => registerPublicDataset(publicDataset)}
                      >
                        {registeringPublic === publicDataset.key ? (
                          <Spinner className="h-4 w-4" />
                        ) : (
                          <Database className="h-4 w-4" />
                        )}
                        {isRegistered ? tx.publicDatasetRegistered : tx.registerPublicDataset}
                      </button>
                    ) : (
                      <span className="text-[10px] text-slate-500">{tx.publicDatasetReadOnly}</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {loading ? (
        <PageLoading label={tx.loadingDatasets} />
      ) : datasets.length === 0 ? (
        <EmptyState
          title={tx.emptyTitle}
          message={tx.emptyMessage}
          action={
            <button className="btn-accent mt-2" onClick={ensureDemo}>
              <Database className="h-4 w-4" />
              {tx.generateDemo}
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {datasets.map((dataset) => {
            const q = (dataset.quality ?? {}) as Record<string, any>;
            return (
              <article key={dataset.id} className="card flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
                    <Database className="h-5 w-5" />
                  </span>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {dataset.is_demo && <Badge tone="warning">{tx.demoLabel}</Badge>}
                    <Badge tone={dataset.status === "ready" ? "success" : "neutral"}>{statusLabel(dataset.status)}</Badge>
                  </div>
                </div>
                <h2 className="mt-3 text-sm font-bold text-ink">{dataset.name}</h2>
                <p className="mt-1 line-clamp-2 min-h-8 text-xs leading-relaxed text-slate-500">
                  {dataset.description || tx.noDescription}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">{tx.rows}</p>
                    <p className="font-bold text-ink">{formatNumber(dataset.rows_count)}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">{tx.columns}</p>
                    <p className="font-bold text-ink">{formatNumber(dataset.columns_count)}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">{tx.missing}</p>
                    <p className="font-bold text-ink">{Number(q.missing_pct ?? 0).toFixed(1)}%</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">{tx.duplicates}</p>
                    <p className="font-bold text-ink">{formatNumber(Number(q.duplicate_rows ?? 0))}</p>
                  </div>
                </div>
                <p className="mt-3 truncate text-[10px] text-slate-400">
                  {dataset.source} · v{dataset.version} · {formatDate(dataset.created_at)}
                </p>
                <div className="mt-4 flex gap-2">
                  <button className="btn-ghost flex-1" onClick={() => loadDetail(dataset, "variables")}>
                    <Layers className="h-4 w-4" />
                    {tx.explore}
                  </button>
                  {dataset.download_url && (
                    <button
                      className="btn-ghost"
                      title={tx.downloadCsv}
                      onClick={() => downloadFile(`/datasets/${dataset.id}/download`, `${dataset.name}.csv`)}
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <section className="card p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-ink">{tx.expectedSchema}</h2>
            <p className="mt-1 text-xs text-slate-500">{tx.expectedSchemaDesc}</p>
          </div>
          {can("datasets", "write") && (
            <button className="btn-ghost" onClick={ensureDemo}>
              <Plus className="h-4 w-4" />
              {tx.ensureDemo}
            </button>
          )}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {tx.schemaFields.map((item) => (
            <div key={item} className="flex items-start gap-2 rounded-lg border border-slate-100 px-3 py-2 text-[11px] text-slate-600">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              {item}
            </div>
          ))}
        </div>
      </section>

      <Modal
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail?.name ?? tx.dataset}
        description={detail ? `${formatNumber(detail.rows_count)} ${tx.rowsLower} · ${detail.columns_count} ${tx.columnsLower} · checksum ${detail.checksum?.slice(0, 12) ?? "—"}` : undefined}
        size="xl"
        footer={
          detail ? (
            <>
              {detail.download_url && (
                <button
                  className="btn-ghost"
                  onClick={() => downloadFile(`/datasets/${detail.id}/download`, `${detail.name}.csv`)}
                >
                  <Download className="h-4 w-4" />
                  {tx.downloadCsv}
                </button>
              )}
              <button className="btn-primary" onClick={() => setDetail(null)}>
                {tx.close}
              </button>
            </>
          ) : undefined
        }
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {(["variables", "quality", "preview"] as const).map((key) => (
                <button
                  key={key}
                  className={
                    tab === key
                      ? "rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white"
                      : "rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  }
                  onClick={() => switchTab(key)}
                >
                  {key === "variables" ? tx.tabDictionary : key === "quality" ? tx.tabQuality : tx.tabPreview}
                </button>
              ))}
            </div>

            {detailLoading && (
              <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                <Spinner className="h-4 w-4" /> {tx.loadingInfo}
              </div>
            )}

            {tab === "variables" && !detailLoading && (
              <div className="table-wrap rounded-lg border border-slate-100">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>{tx.colVariable}</th>
                      <th>{tx.colType}</th>
                      <th>{tx.colMissing}</th>
                      <th>{tx.colRange}</th>
                      <th>{tx.colMean}</th>
                      <th>{tx.colUnique}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {variables.map((variable) => (
                      <tr key={variable.name}>
                        <td>
                          <p className="font-mono text-[11px] font-semibold text-ink">{variable.name}</p>
                          <p className="text-[10px] text-slate-400">{variable.label}</p>
                        </td>
                        <td className="text-[11px]">{variable.dtype}</td>
                        <td className="text-[11px]">
                          {variable.missing_count} ({variable.missing_pct.toFixed(1)}%)
                        </td>
                        <td className="text-[11px]">
                          {variable.min === null ? "—" : `${variable.min.toFixed(1)} – ${variable.max?.toFixed(1)}`}
                        </td>
                        <td className="text-[11px]">{variable.mean === null ? "—" : variable.mean.toFixed(2)}</td>
                        <td className="text-[11px]">{variable.unique}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === "quality" && !detailLoading && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    [tx.rows, formatNumber(quality.rows)],
                    [tx.columns, formatNumber(quality.columns)],
                    [tx.missing, `${Number(quality.missing_pct ?? 0).toFixed(2)}%`],
                    [tx.duplicates, formatNumber(quality.duplicate_rows)],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
                      <p className="mt-0.5 text-lg font-bold text-ink">{value}</p>
                    </div>
                  ))}
                </div>
                {quality.target && (
                  <div className="rounded-lg border border-slate-100 p-4">
                    <p className="text-xs font-bold text-ink">{tx.outcomeDistribution}</p>
                    <p className="mt-1 text-sm text-slate-600">
                      {tx.prevalenceObserved}{" "}
                      <strong>{(Number(quality.target.prevalence) * 100).toFixed(2)}%</strong>{" "}
                      {tx.prevalenceDetail
                        .replace("{pos}", formatNumber(quality.target.positives))
                        .replace("{neg}", formatNumber(quality.target.negatives))}
                    </p>
                  </div>
                )}
                {quality.missing_by_column && Object.keys(quality.missing_by_column).length > 0 && (
                  <div className="table-wrap rounded-lg border border-slate-100">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>{tx.colVariableMissing}</th>
                          <th>{tx.colCount}</th>
                          <th>{tx.colPercentage}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(quality.missing_by_column as Record<string, { count: number; pct: number }>).map(
                          ([name, value]) => (
                            <tr key={name}>
                              <td className="font-mono text-[11px]">{name}</td>
                              <td>{value.count}</td>
                              <td>{value.pct}%</td>
                            </tr>
                          )
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="rounded-lg bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
                  <FileSpreadsheet className="mr-1.5 inline h-3.5 w-3.5" />
                  {tx.checksumLabel} <span className="break-all font-mono text-[10px]">{detail.checksum ?? "—"}</span>
                </div>
              </div>
            )}

            {tab === "preview" && !detailLoading && preview && (
              <div className="table-wrap rounded-lg border border-slate-100">
                <table className="data-table">
                  <thead>
                    <tr>
                      {preview.columns.slice(0, 14).map((column) => (
                        <th key={column}>{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row, index) => (
                      <tr key={index}>
                        {preview.columns.slice(0, 14).map((column) => (
                          <td key={column} className="whitespace-nowrap text-[11px]">
                            {row[column] === null || row[column] === undefined ? "—" : String(row[column])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview.columns.length > 14 && (
                  <p className="px-3 py-2 text-[10px] text-slate-400">
                    {tx.previewTruncated.replace("{n}", String(preview.columns.length))}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title={tx.uploadTitle}
        description={tx.uploadDescription}
        size="lg"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setUploadOpen(false)}>
              {tx.cancel}
            </button>
            <button className="btn-accent" form="upload-form" disabled={uploading}>
              {uploading ? tx.validating : tx.uploadValidate}
            </button>
          </>
        }
      >
        <form id="upload-form" onSubmit={upload} className="space-y-4">
          <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-4 py-8 text-center">
            <UploadCloud className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-2 text-sm font-semibold text-ink">
              {file ? file.name : tx.selectFile}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : tx.schemaValidated}
            </p>
            <input
              type="file"
              accept=".csv,.xlsx"
              className="mt-3 block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-navy-900 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-navy-800"
              onChange={(event) => {
                const selected = event.target.files?.[0] ?? null;
                setFile(selected);
                if (selected && !meta.name) {
                  setMeta((current) => ({ ...current, name: selected.name.replace(/\.(csv|xlsx)$/i, "") }));
                }
              }}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tx.nameLabel}>
              <input className="input" value={meta.name} onChange={(e) => setMeta({ ...meta, name: e.target.value })} required />
            </Field>
            <Field label={tx.sourceLabel}>
              <input className="input" value={meta.source} onChange={(e) => setMeta({ ...meta, source: e.target.value })} />
            </Field>
            <Field label={tx.licenseLabel}>
              <input className="input" value={meta.license} onChange={(e) => setMeta({ ...meta, license: e.target.value })} />
            </Field>
            <Field label={tx.isDemoLabel}>
              <select className="input" value={meta.is_demo ? "true" : "false"} onChange={(e) => setMeta({ ...meta, is_demo: e.target.value === "true" })}>
                <option value="false">{tx.no}</option>
                <option value="true">{tx.yesDemo}</option>
              </select>
            </Field>
          </div>
          <Field label={tx.descriptionLabel} hint={tx.descriptionHint}>
            <textarea className="input min-h-20" value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} />
          </Field>
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-relaxed text-amber-900">
            {tx.privacyNote}
          </div>
        </form>
      </Modal>
    </div>
  );
}
