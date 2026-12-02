import { useCallback, useEffect, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip as LeafletTooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { Globe2, Info, MapPinned, RefreshCw, ShieldCheck, Wind } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../lib/api";
import { formatNumber, formatPct } from "../lib/format";
import { useI18n, usePageMessages } from "../i18n/I18nContext";
import { Badge, DemoNotice, ErrorBanner, PageHeader, PageLoading } from "../components/ui";

interface RegionRow {
  region: string;
  lat: number;
  lon: number;
  patients: number;
  predictions: number;
  mean_risk: number | null;
  high_risk: number;
  pm25: number;
  pm25_source: string;
  green_space: number | null;
}

interface GeoResponse {
  regions: RegionRow[];
  days: number;
  environmental_note: string;
  privacy_note: string;
  generated_at: string;
}

const M = {
  es: {
    loadError: "No se pudo cargar el análisis territorial.",
    loading: "Cargando análisis territorial…",
    noData: "Sin datos territoriales.",
    eyebrow: "Salud territorial",
    title: "Análisis geoespacial",
    description:
      "Distribución agregada de la cohorte y del riesgo estimado por región. No se exponen coordenadas de personas ni identificadores individuales.",
    days90: "90 días",
    days180: "180 días",
    days365: "365 días",
    refresh: "Actualizar",
    demoNotice:
      "Las coordenadas son centroides regionales aproximados y los valores de PM2.5 son ilustrativos del modo demo. No provienen de estaciones de monitoreo ni de datos oficiales.",
    mapTitle: "Mapa de riesgo medio",
    mapSubtitle: "El tamaño del círculo representa pacientes; el color, el riesgo medio.",
    patients: "Pacientes",
    predictions: "Predicciones",
    meanRisk: "Riesgo medio",
    noDataShort: "Sin datos",
    highRisk: "Riesgo alto",
    pm25: "PM2.5",
    legendLow: "Riesgo bajo",
    legendModerate: "Moderado",
    legendHigh: "Alto",
    legendNoPredictions: "Sin predicciones",
    indicators: "Indicadores territoriales",
    patientsShort: "{n} pac.",
    pmRiskChart: "PM2.5 y riesgo medio",
    pm25Bar: "PM2.5 µg/m³",
    riskBar: "Riesgo medio (%)",
    environmentalNote:
      "Las concentraciones de PM2.5 y la cobertura verde son valores de demostración y no provienen de estaciones de monitoreo. Para uso real deben integrarse fuentes oficiales con trazabilidad y licencia.",
    privacyNote: "Solo se muestran agregados por región; no se exponen coordenadas de personas.",
    detailTitle: "Detalle por región",
    detailSubtitle: "Agregados de pacientes activos y predicciones del periodo.",
    regions: "{n} regiones",
    region: "Región",
    patientsCol: "Pacientes",
    predictionsCol: "Predicciones",
    meanRiskCol: "Riesgo medio",
    highRiskCol: "Riesgo alto",
    pm25Col: "PM2.5 (µg/m³)",
    greenSpace: "Espacio verde",
    pm25Source: "Fuente PM2.5",
  },
  en: {
    loadError: "The territorial analysis could not be loaded.",
    loading: "Loading territorial analysis…",
    noData: "No territorial data.",
    eyebrow: "Territorial health",
    title: "Geospatial analysis",
    description:
      "Aggregated distribution of the cohort and estimated risk by region. No personal coordinates or individual identifiers are exposed.",
    days90: "90 days",
    days180: "180 days",
    days365: "365 days",
    refresh: "Refresh",
    demoNotice:
      "Coordinates are approximate regional centroids and PM2.5 values are illustrative demo data. They do not come from monitoring stations or official data.",
    mapTitle: "Mean risk map",
    mapSubtitle: "Circle size represents patients; color represents mean risk.",
    patients: "Patients",
    predictions: "Predictions",
    meanRisk: "Mean risk",
    noDataShort: "No data",
    highRisk: "High risk",
    pm25: "PM2.5",
    legendLow: "Low risk",
    legendModerate: "Moderate",
    legendHigh: "High",
    legendNoPredictions: "No predictions",
    indicators: "Territorial indicators",
    patientsShort: "{n} pat.",
    pmRiskChart: "PM2.5 and mean risk",
    pm25Bar: "PM2.5 µg/m³",
    riskBar: "Mean risk (%)",
    environmentalNote:
      "PM2.5 concentrations and green coverage are demonstration values and do not come from monitoring stations. For real use, official sources with traceability and licensing must be integrated.",
    privacyNote: "Only regional aggregates are shown; no personal coordinates are exposed.",
    detailTitle: "Detail by region",
    detailSubtitle: "Aggregates of active patients and predictions for the period.",
    regions: "{n} regions",
    region: "Region",
    patientsCol: "Patients",
    predictionsCol: "Predictions",
    meanRiskCol: "Mean risk",
    highRiskCol: "High risk",
    pm25Col: "PM2.5 (µg/m³)",
    greenSpace: "Green space",
    pm25Source: "PM2.5 source",
  },
};

const PM25_SOURCE_LABELS: Record<string, { es: string; en: string }> = {
  "Promedio de registros de pacientes (demo)": {
    es: "Promedio de registros de pacientes (demo)",
    en: "Average of patient records (demo)",
  },
  "Valor regional ilustrativo": {
    es: "Valor regional ilustrativo",
    en: "Illustrative regional value",
  },
};

function riskFill(risk: number | null): string {
  if (risk === null) return "#94a3b8";
  if (risk >= 0.25) return "#c53030";
  if (risk >= 0.1) return "#b7791f";
  return "#2f855a";
}

export default function GeographyPage() {
  const tx = usePageMessages(M);
  const { lang } = useI18n();
  const [data, setData] = useState<GeoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [days, setDays] = useState(365);

  const pm25SourceLabel = (source: string) => PM25_SOURCE_LABELS[source]?.[lang] ?? source;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await api.get<GeoResponse>(`/geo/regions?days=${days}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : tx.loadError);
    } finally {
      setLoading(false);
    }
  }, [days, tx.loadError]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <PageLoading label={tx.loading} />;
  if (!data) return <ErrorBanner message={error || tx.noData} onRetry={load} />;

  const maxPatients = Math.max(1, ...data.regions.map((region) => region.patients));
  const ranked = [...data.regions].sort((a, b) => (b.mean_risk ?? -1) - (a.mean_risk ?? -1));

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={tx.eyebrow}
        title={tx.title}
        description={tx.description}
        actions={
          <>
            <select className="input w-auto" value={days} onChange={(event) => setDays(Number(event.target.value))}>
              <option value={90}>{tx.days90}</option>
              <option value={180}>{tx.days180}</option>
              <option value={365}>{tx.days365}</option>
            </select>
            <button className="btn-ghost" onClick={load}>
              <RefreshCw className="h-4 w-4" />
              {tx.refresh}
            </button>
          </>
        }
      />

      <DemoNotice>{tx.demoNotice}</DemoNotice>
      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <section className="card overflow-hidden">
          <div className="card-header">
            <div>
              <h2 className="text-sm font-bold text-ink">{tx.mapTitle}</h2>
              <p className="text-xs text-slate-500">{tx.mapSubtitle}</p>
            </div>
            <Globe2 className="h-4 w-4 text-slate-400" />
          </div>
          <div className="h-[440px] w-full">
            <MapContainer center={[4.6, -74.1]} zoom={5} scrollWheelZoom className="h-full w-full">
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {data.regions.map((region) => (
                <CircleMarker
                  key={region.region}
                  center={[region.lat, region.lon]}
                  radius={8 + Math.sqrt(region.patients) * 2.2}
                  pathOptions={{
                    color: riskFill(region.mean_risk),
                    fillColor: riskFill(region.mean_risk),
                    fillOpacity: 0.45,
                    weight: 2,
                  }}
                >
                  <Popup>
                    <div className="min-w-[180px] text-xs">
                      <p className="font-bold text-ink">{region.region}</p>
                      <p className="mt-1">{tx.patients}: {region.patients}</p>
                      <p>{tx.predictions}: {region.predictions}</p>
                      <p>{tx.meanRisk}: {region.mean_risk === null ? tx.noDataShort : formatPct(region.mean_risk)}</p>
                      <p>{tx.highRisk}: {region.high_risk}</p>
                      <p>{tx.pm25}: {region.pm25} µg/m³</p>
                    </div>
                  </Popup>
                  <LeafletTooltip direction="top" offset={[0, -4]} opacity={0.95}>
                    {region.region}
                  </LeafletTooltip>
                </CircleMarker>
              ))}
            </MapContainer>
          </div>
          <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 px-5 py-3 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> {tx.legendLow}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> {tx.legendModerate}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-600" /> {tx.legendHigh}</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> {tx.legendNoPredictions}</span>
          </div>
        </section>

        <div className="space-y-4">
          <section className="card p-5">
            <div className="flex items-center gap-2">
              <MapPinned className="h-4 w-4 text-accent-600" />
              <h2 className="text-sm font-bold text-ink">{tx.indicators}</h2>
            </div>
            <div className="mt-4 space-y-3">
              {ranked.slice(0, 6).map((region, index) => (
                <div key={region.region} className="flex items-center gap-3">
                  <span className="w-4 text-[10px] font-bold text-slate-400">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate font-medium text-slate-700">{region.region}</span>
                      <span className="shrink-0 font-semibold text-ink">
                        {region.mean_risk === null ? "—" : formatPct(region.mean_risk)}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, ((region.mean_risk ?? 0) / 0.4) * 100)}%`,
                          background: riskFill(region.mean_risk),
                        }}
                      />
                    </div>
                  </div>
                  <span className="shrink-0 text-[10px] text-slate-400">{tx.patientsShort.replace("{n}", formatNumber(region.patients))}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="card p-5">
            <div className="flex items-center gap-2">
              <Wind className="h-4 w-4 text-accent-600" />
              <h2 className="text-sm font-bold text-ink">{tx.pmRiskChart}</h2>
            </div>
            <div className="mt-3 h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.regions.map((region) => ({
                    region: region.region.slice(0, 9),
                    pm25: region.pm25,
                    risk: (region.mean_risk ?? 0) * 100,
                  }))}
                  margin={{ top: 4, right: 4, left: -22, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e6edf6" vertical={false} />
                  <XAxis dataKey="region" tick={{ fontSize: 8 }} tickLine={false} axisLine={false} interval={0} angle={-25} height={42} textAnchor="end" />
                  <YAxis tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                  <Bar dataKey="pm25" name={tx.pm25Bar} fill="#6a94c2" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="risk" name={tx.riskBar} fill="#c53030" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-[11px] leading-relaxed text-sky-900">
            <Info className="mr-1 inline h-3.5 w-3.5" />
            {lang === "en" ? tx.environmentalNote : data.environmental_note}
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-[11px] leading-relaxed text-emerald-900">
            <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
            {lang === "en" ? tx.privacyNote : data.privacy_note}
          </div>
        </div>
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="text-sm font-bold text-ink">{tx.detailTitle}</h2>
            <p className="text-xs text-slate-500">{tx.detailSubtitle}</p>
          </div>
          <Badge tone="info">{tx.regions.replace("{n}", String(data.regions.length))}</Badge>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>{tx.region}</th>
                <th>{tx.patientsCol}</th>
                <th>{tx.predictionsCol}</th>
                <th>{tx.meanRiskCol}</th>
                <th>{tx.highRiskCol}</th>
                <th>{tx.pm25Col}</th>
                <th>{tx.greenSpace}</th>
                <th>{tx.pm25Source}</th>
              </tr>
            </thead>
            <tbody>
              {data.regions.map((region) => (
                <tr key={region.region}>
                  <td className="font-medium text-ink">{region.region}</td>
                  <td>{formatNumber(region.patients)}</td>
                  <td>{formatNumber(region.predictions)}</td>
                  <td className="font-semibold">{region.mean_risk === null ? "—" : formatPct(region.mean_risk)}</td>
                  <td>{region.high_risk}</td>
                  <td>{region.pm25}</td>
                  <td>{region.green_space === null ? "—" : `${region.green_space}%`}</td>
                  <td className="text-[10px] text-slate-400">{pm25SourceLabel(region.pm25_source)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
