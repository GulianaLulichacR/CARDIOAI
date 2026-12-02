import { useCallback, useEffect, useState } from "react";
import {
  Download,
  FileBarChart,
  FileSpreadsheet,
  FileText,
  Layers,
  Loader2,
  Plus,
} from "lucide-react";
import { api, downloadFile } from "../lib/api";
import { formatDateTime } from "../lib/format";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useI18n, usePageMessages } from "../i18n/I18nContext";
import {
  Badge,
  DemoNotice,
  EmptyState,
  ErrorBanner,
  Field,
  PageHeader,
  PageLoading,
  Spinner,
} from "../components/ui";

interface ReportItem {
  id: number;
  report_type: string;
  title: string;
  format: string;
  filename: string;
  filters: Record<string, unknown>;
  size_bytes: number;
  created_at: string;
  download_url: string;
}

interface ReportTypes {
  types: { key: string; label: string }[];
  formats: { key: string; mime: string }[];
}

const FORMAT_ICON: Record<string, typeof FileText> = {
  pdf: FileText,
  docx: FileText,
  xlsx: FileSpreadsheet,
};

const REPORT_TYPE_LABELS: Record<string, { es: string; en: string }> = {
  operational: { es: "Reporte operacional", en: "Operational report" },
  management: { es: "Reporte gerencial", en: "Management report" },
  statistical: { es: "Reporte estadístico", en: "Statistical report" },
  predictions: { es: "Reporte de predicciones", en: "Predictions report" },
  model_performance: { es: "Reporte de rendimiento de modelos", en: "Model performance report" },
  explainability: { es: "Reporte de explicabilidad", en: "Explainability report" },
  audit: { es: "Reporte de auditoría", en: "Audit report" },
  data_quality: { es: "Reporte de calidad de datos", en: "Data quality report" },
};

const M = {
  es: {
    loadError: "No se pudieron cargar los reportes.",
    generated: "Reporte generado: {file}",
    generateError: "No se pudo generar el reporte.",
    eyebrow: "Documentación",
    title: "Reportes",
    description:
      "Generación de documentos PDF, DOCX y XLSX con indicadores, rendimiento de modelos, explicabilidad, auditoría y calidad de datos.",
    demoNotice:
      "Los reportes incluyen una advertencia de uso responsable y la etiqueta de demostración. No deben presentarse como resultados clínicos validados.",
    newReport: "Nuevo reporte",
    newReportHint:
      "Seleccione el tipo de documento, el formato de salida y el periodo de análisis. El archivo queda registrado en la bitácora.",
    reportType: "Tipo de reporte",
    format: "Formato",
    analysisPeriod: "Periodo de análisis",
    last30: "Últimos 30 días",
    last90: "Últimos 90 días",
    last180: "Últimos 180 días",
    lastYear: "Último año",
    last2Years: "Últimos 2 años",
    generating: "Generando documento…",
    generate: "Generar reporte",
    noPermission: "Su rol puede consultar y descargar reportes, pero no generarlos.",
    generatedReports: "Reportes generados",
    historyHint: "Historial reciente de documentos de la plataforma.",
    documents: "{n} documentos",
    loadingReports: "Cargando reportes…",
    emptyTitle: "Sin reportes",
    emptyMessage:
      "Genere el primer documento con el formulario de la izquierda. Los archivos se almacenan localmente en data/reports.",
    colDocument: "Documento",
    colType: "Tipo",
    colFormat: "Formato",
    colSize: "Tamaño",
    colGenerated: "Generado",
    colAction: "Acción",
    download: "Descargar",
    cards: [
      ["Trazabilidad", "Cada descarga y generación se registra en la bitácora append-only con usuario, IP y fecha."],
      ["Contenido", "Los reportes incluyen metadatos, advertencia de uso, tablas y —en PDF— una gráfica de distribución de riesgo."],
      ["Privacidad", "Los documentos usan agregados y códigos de registro; no incluyen nombres ni identificadores personales."],
    ],
  },
  en: {
    loadError: "The reports could not be loaded.",
    generated: "Report generated: {file}",
    generateError: "The report could not be generated.",
    eyebrow: "Documentation",
    title: "Reports",
    description:
      "Generation of PDF, DOCX and XLSX documents with indicators, model performance, explainability, audit and data quality.",
    demoNotice:
      "Reports include a responsible-use warning and the demonstration label. They must not be presented as validated clinical results.",
    newReport: "New report",
    newReportHint:
      "Select the document type, output format and analysis period. The file is recorded in the audit log.",
    reportType: "Report type",
    format: "Format",
    analysisPeriod: "Analysis period",
    last30: "Last 30 days",
    last90: "Last 90 days",
    last180: "Last 180 days",
    lastYear: "Last year",
    last2Years: "Last 2 years",
    generating: "Generating document…",
    generate: "Generate report",
    noPermission: "Your role can view and download reports, but not generate them.",
    generatedReports: "Generated reports",
    historyHint: "Recent history of platform documents.",
    documents: "{n} documents",
    loadingReports: "Loading reports…",
    emptyTitle: "No reports",
    emptyMessage:
      "Generate the first document with the form on the left. Files are stored locally in data/reports.",
    colDocument: "Document",
    colType: "Type",
    colFormat: "Format",
    colSize: "Size",
    colGenerated: "Generated",
    colAction: "Action",
    download: "Download",
    cards: [
      ["Traceability", "Every download and generation is recorded in the append-only audit log with user, IP and date."],
      ["Content", "Reports include metadata, a usage warning, tables and —in PDF— a risk distribution chart."],
      ["Privacy", "Documents use aggregates and record codes; they do not include names or personal identifiers."],
    ],
  },
};

export default function ReportsPage() {
  const { can } = useAuth();
  const { notify } = useToast();
  const tx = usePageMessages(M);
  const { lang } = useI18n();
  const [items, setItems] = useState<ReportItem[]>([]);
  const [types, setTypes] = useState<ReportTypes | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reportType, setReportType] = useState("operational");
  const [format, setFormat] = useState("pdf");
  const [days, setDays] = useState(180);
  const [generating, setGenerating] = useState(false);

  const reportTypeLabel = (key: string, fallback?: string) =>
    REPORT_TYPE_LABELS[key]?.[lang] ?? fallback ?? key;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [catalog, reports] = await Promise.all([
        api.get<ReportTypes>("/reports/types"),
        api.get<ReportItem[]>("/reports"),
      ]);
      setTypes(catalog);
      setItems(reports);
    } catch (err) {
      setError(err instanceof Error ? err.message : tx.loadError);
    } finally {
      setLoading(false);
    }
  }, [tx.loadError]);

  useEffect(() => {
    load();
  }, [load]);

  const generate = async () => {
    setGenerating(true);
    try {
      const result = await api.post<ReportItem>("/reports", { report_type: reportType, format, days });
      notify(tx.generated.replace("{file}", result.filename), "success");
      const reports = await api.get<ReportItem[]>("/reports");
      setItems(reports);
    } catch (err) {
      notify(err instanceof Error ? err.message : tx.generateError, "error");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={tx.eyebrow}
        title={tx.title}
        description={tx.description}
      />

      <DemoNotice>{tx.demoNotice}</DemoNotice>

      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
        <section className="card p-5">
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-accent-600" />
            <h2 className="text-sm font-bold text-ink">{tx.newReport}</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {tx.newReportHint}
          </p>
          <div className="mt-4 space-y-3">
            <Field label={tx.reportType}>
              <select className="input" value={reportType} onChange={(event) => setReportType(event.target.value)}>
                {(types?.types ?? []).map((item) => (
                  <option key={item.key} value={item.key}>
                    {reportTypeLabel(item.key, item.label)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={tx.format}>
              <div className="grid grid-cols-3 gap-2">
                {["pdf", "docx", "xlsx"].map((item) => {
                  const Icon = FORMAT_ICON[item] ?? FileText;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setFormat(item)}
                      className={
                        format === item
                          ? "flex flex-col items-center gap-1 rounded-lg border-2 border-accent-500 bg-accent-50 px-2 py-3 text-xs font-bold uppercase text-accent-700"
                          : "flex flex-col items-center gap-1 rounded-lg border border-slate-200 px-2 py-3 text-xs font-bold uppercase text-slate-500 hover:bg-slate-50"
                      }
                    >
                      <Icon className="h-5 w-5" />
                      {item}
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label={tx.analysisPeriod}>
              <select className="input" value={days} onChange={(event) => setDays(Number(event.target.value))}>
                <option value={30}>{tx.last30}</option>
                <option value={90}>{tx.last90}</option>
                <option value={180}>{tx.last180}</option>
                <option value={365}>{tx.lastYear}</option>
                <option value={730}>{tx.last2Years}</option>
              </select>
            </Field>
            <button className="btn-accent w-full" onClick={generate} disabled={generating || !can("reports", "write")}>
              {generating ? <Spinner className="h-4 w-4 text-white" /> : <FileBarChart className="h-4 w-4" />}
              {generating ? tx.generating : tx.generate}
            </button>
            {!can("reports", "write") && (
              <p className="text-[10px] text-amber-700">
                {tx.noPermission}
              </p>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-bold text-ink">{tx.generatedReports}</h2>
              <p className="text-xs text-slate-500">{tx.historyHint}</p>
            </div>
            <Badge tone="info">{tx.documents.replace("{n}", String(items.length))}</Badge>
          </div>
          {loading ? (
            <PageLoading label={tx.loadingReports} />
          ) : items.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title={tx.emptyTitle}
                message={tx.emptyMessage}
              />
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{tx.colDocument}</th>
                    <th>{tx.colType}</th>
                    <th>{tx.colFormat}</th>
                    <th>{tx.colSize}</th>
                    <th>{tx.colGenerated}</th>
                    <th className="text-right">{tx.colAction}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const Icon = FORMAT_ICON[item.format] ?? FileText;
                    return (
                      <tr key={item.id}>
                        <td>
                          <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-50 text-navy-700">
                              <Icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="max-w-[220px] truncate text-xs font-semibold text-ink">{reportTypeLabel(item.report_type, item.title)}</p>
                              <p className="max-w-[220px] truncate font-mono text-[10px] text-slate-400">{item.filename}</p>
                            </div>
                          </div>
                        </td>
                        <td className="text-[11px]">{reportTypeLabel(item.report_type)}</td>
                        <td><Badge tone="neutral">{item.format.toUpperCase()}</Badge></td>
                        <td className="text-[11px]">{(item.size_bytes / 1024).toFixed(1)} KB</td>
                        <td className="text-[11px]">{formatDateTime(item.created_at)}</td>
                        <td>
                          <button
                            className="btn-ghost ml-auto px-2 py-1 text-[11px]"
                            onClick={() => downloadFile(item.download_url.replace("/api", ""), item.filename)}
                          >
                            <Download className="h-3.5 w-3.5" />
                            {tx.download}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {tx.cards.map(([title, text]) => (
          <div key={title} className="card p-4">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-accent-600" />
              <p className="text-xs font-bold text-ink">{title}</p>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">{text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
