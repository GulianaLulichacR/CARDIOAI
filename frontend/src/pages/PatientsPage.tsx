import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  Download,
  Eye,
  Filter,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Stethoscope,
  UserRound,
  XCircle,
} from "lucide-react";
import { api, buildQuery, downloadFile } from "../lib/api";
import type { Patient } from "../lib/types";
import { formatDate, formatPct, riskLabel } from "../lib/format";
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
  Pagination,
  RiskBadge,
} from "../components/ui";

interface Options {
  regions: string[];
  sex: string[];
  education: string[];
  income_level: string[];
  smoking: string[];
}

interface PatientForm {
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
  event: string;
  followup_years: number | "";
  cohort_year: number | "";
  notes: string;
}

const EMPTY_FORM: PatientForm = {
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
  event: "",
  followup_years: "",
  cohort_year: "",
  notes: "",
};

const M = {
  es: {
    eyebrow: "Cohorte",
    title: "Pacientes y registros",
    description:
      "Gestión de registros clínicos seudonimizados. Los códigos identifican al registro, no a la persona; la plataforma no almacena datos personales identificables.",
    exportCsv: "Exportar CSV",
    newRecord: "Nuevo registro",
    demoNoticeBefore: "Los registros precargados son ",
    demoNoticeStrong: "generados para demostración",
    demoNoticeAfter:
      " (semilla fija) y se incluyen para demostrar el flujo completo. No corresponden a personas reales.",
    search: "Buscar",
    searchPlaceholder: "Código o región…",
    region: "Región",
    allRegions: "Todas",
    sex: "Sexo",
    allSex: "Todos",
    sexOther: "Otro",
    apply: "Aplicar",
    errorLoad: "No se pudieron cargar los pacientes.",
    cohortRecords: "Registros de la cohorte",
    recordsSummary: "{n} registros activos · página {page}",
    loadingRecords: "Cargando registros…",
    emptyTitle: "Sin registros",
    emptyMessage:
      "No se encontraron pacientes con los filtros actuales. Ajuste la búsqueda o cree un registro.",
    createRecord: "Crear registro",
    colCode: "Código",
    colAgeSex: "Edad / Sexo",
    colRegion: "Región",
    colSmoking: "Tabaquismo",
    colBp: "PA",
    colBmi: "IMC",
    colLastPrediction: "Última predicción",
    colActions: "Acciones",
    years: "años",
    noPrediction: "Sin predicción",
    viewDetail: "Ver detalle",
    predictRisk: "Predecir riesgo",
    edit: "Editar",
    deactivate: "Desactivar",
    editTitle: "Editar {code}",
    newClinicalRecord: "Nuevo registro clínico",
    formDescription:
      "Los campos clínicos alimentan el modelo de riesgo. Verifique unidades antes de guardar.",
    cancel: "Cancelar",
    saving: "Guardando…",
    saveChanges: "Guardar cambios",
    generalData: "Datos generales",
    ageYears: "Edad (años)",
    residence: "Residencia",
    urban: "Urbana",
    rural: "Rural",
    education: "Educación",
    income: "Ingreso",
    clinicalFactors: "Factores clínicos",
    smoking: "Tabaquismo",
    never: "Nunca",
    exSmoker: "Exfumador",
    smoker: "Fumador",
    bmiKg: "IMC (kg/m²)",
    physicalActivity: "Actividad física (min/sem)",
    systolic: "Presión sistólica (mmHg)",
    diastolic: "Presión diastólica (mmHg)",
    totalCholesterol: "Colesterol total (mg/dL)",
    hdl: "HDL (mg/dL)",
    glucose: "Glucosa (mg/dL)",
    alcohol: "Alcohol (unidades/sem)",
    stress: "Estrés percibido (1-10)",
    pm25: "PM2.5 (µg/m³)",
    greenSpace: "Espacio verde (%)",
    diabetes: "Diabetes",
    hypertension: "Hipertensión",
    familyHistory: "Antecedente familiar",
    followupOptional: "Seguimiento (opcional)",
    cohortYear: "Año de cohorte",
    followupYears: "Años de seguimiento",
    observedEvent: "Evento observado",
    unknownNoFollowup: "Desconocido / sin seguimiento",
    yes: "Sí",
    no: "No",
    notes: "Notas",
    notesPlaceholder: "Observaciones de investigación, no datos identificables.",
    recordTitle: "Registro {code}",
    detail: "Detalle",
    newPrediction: "Nueva predicción",
    close: "Cerrar",
    loadingDetail: "Cargando detalle…",
    demoLabel: "Demo",
    updated: "Actualizado {date}",
    bmiShort: "IMC",
    bpShort: "PA",
    cholesterolShort: "Colesterol",
    hdlShort: "HDL",
    glucoseShort: "Glucosa",
    activityShort: "Actividad",
    pm25Short: "PM2.5",
    stressShort: "Estrés",
    minPerWeek: "min/sem",
    smokingLabel: "Tabaquismo:",
    diabetesLabel: "Diabetes:",
    hypertensionLabel: "Hipertensión:",
    familyHistoryLabel: "Antecedente familiar:",
    educationLabel: "Educación:",
    incomeLabel: "Ingreso:",
    predictionHistory: "Historial de predicciones",
    colDate: "Fecha",
    colLevel: "Nivel",
    colProbability: "Probabilidad",
    colHorizon: "Horizonte",
    noPredictions: "Este registro todavía no tiene predicciones.",
    researchNote:
      "Registro de investigación. No contiene datos personales identificables y no debe usarse para decisiones asistenciales.",
    confirmDeactivate: "¿Desactivar el registro {code}? Se conservará para trazabilidad.",
    notifyUpdated: "Registro actualizado.",
    notifyCreated: "Paciente creado correctamente.",
    notifySaveError: "No se pudo guardar el registro.",
    notifyDeactivated: "Registro desactivado.",
    notifyDeactivateError: "No se pudo desactivar.",
  },
  en: {
    eyebrow: "Cohort",
    title: "Patients and records",
    description:
      "Management of pseudonymized clinical records. Codes identify the record, not the person; the platform does not store personally identifiable data.",
    exportCsv: "Export CSV",
    newRecord: "New record",
    demoNoticeBefore: "The preloaded records are ",
    demoNoticeStrong: "generated for demonstration",
    demoNoticeAfter:
      " (fixed seed) and are included to demonstrate the full flow. They do not correspond to real people.",
    search: "Search",
    searchPlaceholder: "Code or region…",
    region: "Region",
    allRegions: "All",
    sex: "Sex",
    allSex: "All",
    sexOther: "Other",
    apply: "Apply",
    errorLoad: "Patients could not be loaded.",
    cohortRecords: "Cohort records",
    recordsSummary: "{n} active records · page {page}",
    loadingRecords: "Loading records…",
    emptyTitle: "No records",
    emptyMessage: "No patients matched the current filters. Adjust your search or create a record.",
    createRecord: "Create record",
    colCode: "Code",
    colAgeSex: "Age / Sex",
    colRegion: "Region",
    colSmoking: "Smoking",
    colBp: "BP",
    colBmi: "BMI",
    colLastPrediction: "Last prediction",
    colActions: "Actions",
    years: "years",
    noPrediction: "No prediction",
    viewDetail: "View details",
    predictRisk: "Predict risk",
    edit: "Edit",
    deactivate: "Deactivate",
    editTitle: "Edit {code}",
    newClinicalRecord: "New clinical record",
    formDescription: "Clinical fields feed the risk model. Verify units before saving.",
    cancel: "Cancel",
    saving: "Saving…",
    saveChanges: "Save changes",
    generalData: "General data",
    ageYears: "Age (years)",
    residence: "Residence",
    urban: "Urban",
    rural: "Rural",
    education: "Education",
    income: "Income",
    clinicalFactors: "Clinical factors",
    smoking: "Smoking",
    never: "Never",
    exSmoker: "Former smoker",
    smoker: "Smoker",
    bmiKg: "BMI (kg/m²)",
    physicalActivity: "Physical activity (min/wk)",
    systolic: "Systolic pressure (mmHg)",
    diastolic: "Diastolic pressure (mmHg)",
    totalCholesterol: "Total cholesterol (mg/dL)",
    hdl: "HDL (mg/dL)",
    glucose: "Glucose (mg/dL)",
    alcohol: "Alcohol (units/wk)",
    stress: "Perceived stress (1-10)",
    pm25: "PM2.5 (µg/m³)",
    greenSpace: "Green space (%)",
    diabetes: "Diabetes",
    hypertension: "Hypertension",
    familyHistory: "Family history",
    followupOptional: "Follow-up (optional)",
    cohortYear: "Cohort year",
    followupYears: "Follow-up years",
    observedEvent: "Observed event",
    unknownNoFollowup: "Unknown / no follow-up",
    yes: "Yes",
    no: "No",
    notes: "Notes",
    notesPlaceholder: "Research observations, no identifiable data.",
    recordTitle: "Record {code}",
    detail: "Details",
    newPrediction: "New prediction",
    close: "Close",
    loadingDetail: "Loading details…",
    demoLabel: "Demo",
    updated: "Updated {date}",
    bmiShort: "BMI",
    bpShort: "BP",
    cholesterolShort: "Cholesterol",
    hdlShort: "HDL",
    glucoseShort: "Glucose",
    activityShort: "Activity",
    pm25Short: "PM2.5",
    stressShort: "Stress",
    minPerWeek: "min/wk",
    smokingLabel: "Smoking:",
    diabetesLabel: "Diabetes:",
    hypertensionLabel: "Hypertension:",
    familyHistoryLabel: "Family history:",
    educationLabel: "Education:",
    incomeLabel: "Income:",
    predictionHistory: "Prediction history",
    colDate: "Date",
    colLevel: "Level",
    colProbability: "Probability",
    colHorizon: "Horizon",
    noPredictions: "This record has no predictions yet.",
    researchNote:
      "Research record. It contains no personally identifiable data and must not be used for care decisions.",
    confirmDeactivate: "Deactivate record {code}? It will be kept for traceability.",
    notifyUpdated: "Record updated.",
    notifyCreated: "Patient created successfully.",
    notifySaveError: "The record could not be saved.",
    notifyDeactivated: "Record deactivated.",
    notifyDeactivateError: "It could not be deactivated.",
  },
};

const SEX_LABELS: Record<string, { es: string; en: string }> = {
  F: { es: "F", en: "F" },
  M: { es: "M", en: "M" },
  Otro: { es: "Otro", en: "Other" },
};

const EDUCATION_LABELS: Record<string, { es: string; en: string }> = {
  primaria: { es: "Primaria", en: "Primary" },
  secundaria: { es: "Secundaria", en: "Secondary" },
  tecnica: { es: "Técnica", en: "Technical" },
  universitaria: { es: "Universitaria", en: "University" },
  sin_titulo_secundaria: { es: "Sin título de secundaria", en: "No secondary diploma" },
};

const INCOME_LABELS: Record<string, { es: string; en: string }> = {
  bajo: { es: "Bajo", en: "Low" },
  medio: { es: "Medio", en: "Medium" },
  alto: { es: "Alto", en: "High" },
};

const SMOKING_LABELS: Record<string, { es: string; en: string }> = {
  nunca: { es: "Nunca", en: "Never" },
  exfumador: { es: "Exfumador", en: "Former smoker" },
  fumador: { es: "Fumador", en: "Smoker" },
};

function fromPatient(patient: Patient): PatientForm {
  return {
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
    event: patient.event === null ? "" : patient.event ? "true" : "false",
    followup_years: patient.followup_years ?? "",
    cohort_year: patient.cohort_year ?? "",
    notes: patient.notes ?? "",
  };
}

function formPayload(form: PatientForm) {
  return {
    ...form,
    event: form.event === "" ? null : form.event === "true",
    followup_years: form.followup_years === "" ? null : Number(form.followup_years),
    cohort_year: form.cohort_year === "" ? null : Number(form.cohort_year),
    notes: form.notes.trim() || null,
  };
}

export default function PatientsPage() {
  const tx = usePageMessages(M);
  const { lang } = useI18n();
  const { can } = useAuth();
  const { notify } = useToast();
  const [items, setItems] = useState<Patient[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [q, setQ] = useState("");
  const [region, setRegion] = useState("");
  const [sex, setSex] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [options, setOptions] = useState<Options | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [form, setForm] = useState<PatientForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [detail, setDetail] = useState<Patient | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const sexLabel = (value: string) => SEX_LABELS[value]?.[lang] ?? value;
  const educationLabel = (value: string) => EDUCATION_LABELS[value]?.[lang] ?? value;
  const incomeLabel = (value: string) => INCOME_LABELS[value]?.[lang] ?? value;
  const smokingLabel = (value: string) => SMOKING_LABELS[value]?.[lang] ?? value;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.get<{ items: Patient[]; total: number }>(
        `/patients${buildQuery({ q, region, sex, page, page_size: pageSize })}`
      );
      setItems(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : tx.errorLoad);
    } finally {
      setLoading(false);
    }
  }, [q, region, sex, page, pageSize, tx.errorLoad]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api
      .get<Options>("/patients/meta/options")
      .then(setOptions)
      .catch(() => undefined);
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, region: options?.regions[0] ?? EMPTY_FORM.region });
    setFormOpen(true);
  };

  const openEdit = (patient: Patient) => {
    setEditing(patient);
    setForm(fromPatient(patient));
    setFormOpen(true);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.patch(`/patients/${editing.id}`, formPayload(form));
        notify(tx.notifyUpdated, "success");
      } else {
        await api.post("/patients", formPayload(form));
        notify(tx.notifyCreated, "success");
      }
      setFormOpen(false);
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : tx.notifySaveError, "error");
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (patient: Patient) => {
    if (!window.confirm(tx.confirmDeactivate.replace("{code}", patient.code))) return;
    try {
      await api.delete(`/patients/${patient.id}`);
      notify(tx.notifyDeactivated, "success");
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : tx.notifyDeactivateError, "error");
    }
  };

  const openDetail = async (patient: Patient) => {
    setDetail(patient);
    setDetailLoading(true);
    try {
      const full = await api.get<Patient>(`/patients/${patient.id}`);
      setDetail(full);
    } catch {
      /* mantiene el registro de la lista */
    } finally {
      setDetailLoading(false);
    }
  };

  const update = (key: keyof PatientForm, value: string | number | boolean) =>
    setForm((current) => ({ ...current, [key]: value }));

  const regionList = useMemo(() => options?.regions ?? [], [options]);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={tx.eyebrow}
        title={tx.title}
        description={tx.description}
        actions={
          <>
            <button
              className="btn-ghost"
              onClick={() => downloadFile("/patients/export.csv", "pacientes_cardioai.csv")}
            >
              <Download className="h-4 w-4" />
              {tx.exportCsv}
            </button>
            {can("patients", "write") && (
              <button className="btn-accent" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                {tx.newRecord}
              </button>
            )}
          </>
        }
      />

      <DemoNotice>
        {tx.demoNoticeBefore}
        <strong>{tx.demoNoticeStrong}</strong>
        {tx.demoNoticeAfter}
      </DemoNotice>

      <section className="card p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <label className="block flex-1">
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
          <label className="block w-full lg:w-52">
            <span className="label">{tx.region}</span>
            <select
              className="input"
              value={region}
              onChange={(event) => {
                setRegion(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{tx.allRegions}</option>
              {regionList.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="block w-full lg:w-40">
            <span className="label">{tx.sex}</span>
            <select
              className="input"
              value={sex}
              onChange={(event) => {
                setSex(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{tx.allSex}</option>
              <option value="F">F</option>
              <option value="M">M</option>
              <option value="Otro">{tx.sexOther}</option>
            </select>
          </label>
          <button className="btn-ghost" onClick={load}>
            <Filter className="h-4 w-4" />
            {tx.apply}
          </button>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={load} />}

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="text-sm font-bold text-ink">{tx.cohortRecords}</h2>
            <p className="text-xs text-slate-500">
              {tx.recordsSummary.replace("{n}", String(total)).replace("{page}", String(page))}
            </p>
          </div>
        </div>
        {loading ? (
          <PageLoading label={tx.loadingRecords} />
        ) : items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title={tx.emptyTitle}
              message={tx.emptyMessage}
              action={
                can("patients", "write") ? (
                  <button className="btn-accent mt-2" onClick={openCreate}>
                    <Plus className="h-4 w-4" />
                    {tx.createRecord}
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{tx.colCode}</th>
                    <th>{tx.colAgeSex}</th>
                    <th>{tx.colRegion}</th>
                    <th>{tx.colSmoking}</th>
                    <th>{tx.colBp}</th>
                    <th>{tx.colBmi}</th>
                    <th>{tx.colLastPrediction}</th>
                    <th className="text-right">{tx.colActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((patient) => (
                    <tr key={patient.id}>
                      <td>
                        <button className="font-semibold text-accent-700 hover:underline" onClick={() => openDetail(patient)}>
                          {patient.code}
                        </button>
                        <p className="text-[10px] text-slate-400">{formatDate(patient.created_at)}</p>
                      </td>
                      <td>
                        {patient.age} {tx.years} · {sexLabel(patient.sex)}
                      </td>
                      <td>{patient.region}</td>
                      <td className="capitalize">{smokingLabel(patient.smoking)}</td>
                      <td>
                        {patient.systolic_bp}/{patient.diastolic_bp}
                      </td>
                      <td>{patient.bmi.toFixed(1)}</td>
                      <td>
                        {patient.last_prediction ? (
                          <div className="flex items-center gap-2">
                            <RiskBadge level={patient.last_prediction.risk_level} />
                            <span className="text-xs font-semibold">
                              {formatPct(patient.last_prediction.probability)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">{tx.noPrediction}</span>
                        )}
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <button
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                            onClick={() => openDetail(patient)}
                            title={tx.viewDetail}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {can("predictions", "write") && (
                            <Link
                              to={`/prediction?patient_id=${patient.id}`}
                              className="rounded-md p-1.5 text-accent-600 hover:bg-accent-50"
                              title={tx.predictRisk}
                            >
                              <Sparkles className="h-4 w-4" />
                            </Link>
                          )}
                          {can("patients", "write") && (
                            <>
                              <button
                                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                                onClick={() => openEdit(patient)}
                                title={tx.edit}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                className="rounded-md p-1.5 text-red-500 hover:bg-red-50"
                                onClick={() => deactivate(patient)}
                                title={tx.deactivate}
                              >
                                <XCircle className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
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

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? tx.editTitle.replace("{code}", editing.code) : tx.newClinicalRecord}
        description={tx.formDescription}
        size="xl"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setFormOpen(false)}>
              {tx.cancel}
            </button>
            <button className="btn-accent" form="patient-form" disabled={saving}>
              {saving ? tx.saving : editing ? tx.saveChanges : tx.createRecord}
            </button>
          </>
        }
      >
        <form id="patient-form" onSubmit={save} className="space-y-5">
          <div>
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">{tx.generalData}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={tx.ageYears}>
                <input type="number" className="input" value={form.age} onChange={(e) => update("age", Number(e.target.value))} required />
              </Field>
              <Field label={tx.sex}>
                <select className="input" value={form.sex} onChange={(e) => update("sex", e.target.value)}>
                  <option value="F">F</option>
                  <option value="M">M</option>
                  <option value="Otro">{tx.sexOther}</option>
                </select>
              </Field>
              <Field label={tx.region}>
                <select className="input" value={form.region} onChange={(e) => update("region", e.target.value)}>
                  {regionList.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={tx.residence}>
                <select className="input" value={form.urban ? "urbano" : "rural"} onChange={(e) => update("urban", e.target.value === "urbano")}>
                  <option value="urbano">{tx.urban}</option>
                  <option value="rural">{tx.rural}</option>
                </select>
              </Field>
              <Field label={tx.education}>
                <select className="input" value={form.education} onChange={(e) => update("education", e.target.value)}>
                  {(options?.education ?? ["primaria", "secundaria", "tecnica", "universitaria"]).map((item) => (
                    <option key={item} value={item}>
                      {educationLabel(item)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={tx.income}>
                <select className="input" value={form.income_level} onChange={(e) => update("income_level", e.target.value)}>
                  {(options?.income_level ?? ["bajo", "medio", "alto"]).map((item) => (
                    <option key={item} value={item}>
                      {incomeLabel(item)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </div>

          <div>
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">{tx.clinicalFactors}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={tx.smoking}>
                <select className="input" value={form.smoking} onChange={(e) => update("smoking", e.target.value)}>
                  <option value="nunca">{tx.never}</option>
                  <option value="exfumador">{tx.exSmoker}</option>
                  <option value="fumador">{tx.smoker}</option>
                </select>
              </Field>
              <Field label={tx.bmiKg}>
                <input type="number" step="0.1" className="input" value={form.bmi} onChange={(e) => update("bmi", Number(e.target.value))} required />
              </Field>
              <Field label={tx.physicalActivity}>
                <input type="number" className="input" value={form.physical_activity_min} onChange={(e) => update("physical_activity_min", Number(e.target.value))} />
              </Field>
              <Field label={tx.systolic}>
                <input type="number" className="input" value={form.systolic_bp} onChange={(e) => update("systolic_bp", Number(e.target.value))} required />
              </Field>
              <Field label={tx.diastolic}>
                <input type="number" className="input" value={form.diastolic_bp} onChange={(e) => update("diastolic_bp", Number(e.target.value))} required />
              </Field>
              <Field label={tx.totalCholesterol}>
                <input type="number" step="0.1" className="input" value={form.cholesterol_total} onChange={(e) => update("cholesterol_total", Number(e.target.value))} required />
              </Field>
              <Field label={tx.hdl}>
                <input type="number" step="0.1" className="input" value={form.hdl} onChange={(e) => update("hdl", Number(e.target.value))} required />
              </Field>
              <Field label={tx.glucose}>
                <input type="number" step="0.1" className="input" value={form.glucose} onChange={(e) => update("glucose", Number(e.target.value))} required />
              </Field>
              <Field label={tx.alcohol}>
                <input type="number" step="0.1" className="input" value={form.alcohol_units} onChange={(e) => update("alcohol_units", Number(e.target.value))} />
              </Field>
              <Field label={tx.stress}>
                <input type="number" className="input" value={form.stress_level} onChange={(e) => update("stress_level", Number(e.target.value))} />
              </Field>
              <Field label={tx.pm25}>
                <input type="number" step="0.1" className="input" value={form.pm25} onChange={(e) => update("pm25", Number(e.target.value))} />
              </Field>
              <Field label={tx.greenSpace}>
                <input type="number" step="0.1" className="input" value={form.green_space} onChange={(e) => update("green_space", Number(e.target.value))} />
              </Field>
            </div>
            <div className="mt-3 flex flex-wrap gap-5 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700">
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
            </div>
          </div>

          <div>
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {tx.followupOptional}
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={tx.cohortYear}>
                <input type="number" className="input" value={form.cohort_year} onChange={(e) => update("cohort_year", e.target.value === "" ? "" : Number(e.target.value))} placeholder="2018" />
              </Field>
              <Field label={tx.followupYears}>
                <input type="number" step="0.1" className="input" value={form.followup_years} onChange={(e) => update("followup_years", e.target.value === "" ? "" : Number(e.target.value))} placeholder="10.0" />
              </Field>
              <Field label={tx.observedEvent}>
                <select className="input" value={form.event} onChange={(e) => update("event", e.target.value)}>
                  <option value="">{tx.unknownNoFollowup}</option>
                  <option value="true">{tx.yes}</option>
                  <option value="false">{tx.no}</option>
                </select>
              </Field>
            </div>
            <Field label={tx.notes} className="mt-3">
              <textarea className="input min-h-20" value={form.notes} onChange={(e) => update("notes", e.target.value)} placeholder={tx.notesPlaceholder} />
            </Field>
          </div>
        </form>
      </Modal>

      <Modal
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail ? tx.recordTitle.replace("{code}", detail.code) : tx.detail}
        description={detail ? `${detail.age} ${tx.years} · ${sexLabel(detail.sex)} · ${detail.region}` : undefined}
        size="lg"
        footer={
          detail ? (
            <>
              {detail.last_prediction && (
                <Link to={`/prediction?patient_id=${detail.id}`} className="btn-ghost">
                  <Sparkles className="h-4 w-4" />
                  {tx.newPrediction}
                </Link>
              )}
              <button className="btn-primary" onClick={() => setDetail(null)}>
                {tx.close}
              </button>
            </>
          ) : undefined
        }
      >
        {detailLoading && <PageLoading label={tx.loadingDetail} />}
        {detail && !detailLoading && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              {detail.is_demo && <Badge tone="warning">{tx.demoLabel}</Badge>}
              {detail.last_prediction ? <RiskBadge level={detail.last_prediction.risk_level} /> : <Badge>{tx.noPrediction}</Badge>}
              <span className="text-xs text-slate-500">{tx.updated.replace("{date}", formatDate(detail.updated_at))}</span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                [tx.bmiShort, `${detail.bmi.toFixed(1)} kg/m²`],
                [tx.bpShort, `${detail.systolic_bp}/${detail.diastolic_bp} mmHg`],
                [tx.cholesterolShort, `${detail.cholesterol_total.toFixed(0)} mg/dL`],
                [tx.hdlShort, `${detail.hdl.toFixed(0)} mg/dL`],
                [tx.glucoseShort, `${detail.glucose.toFixed(0)} mg/dL`],
                [tx.activityShort, `${detail.physical_activity_min} ${tx.minPerWeek}`],
                [tx.pm25Short, `${detail.pm25.toFixed(1)} µg/m³`],
                [tx.stressShort, `${detail.stress_level}/10`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">{value}</p>
                </div>
              ))}
            </div>
            <div className="grid gap-2 rounded-lg border border-slate-100 p-4 text-sm sm:grid-cols-3">
              <p>
                <span className="text-slate-500">{tx.smokingLabel}</span>{" "}
                <span className="font-medium capitalize">{smokingLabel(detail.smoking)}</span>
              </p>
              <p>
                <span className="text-slate-500">{tx.diabetesLabel}</span>{" "}
                <span className="font-medium">{detail.diabetes ? tx.yes : tx.no}</span>
              </p>
              <p>
                <span className="text-slate-500">{tx.hypertensionLabel}</span>{" "}
                <span className="font-medium">{detail.hypertension ? tx.yes : tx.no}</span>
              </p>
              <p>
                <span className="text-slate-500">{tx.familyHistoryLabel}</span>{" "}
                <span className="font-medium">{detail.family_history ? tx.yes : tx.no}</span>
              </p>
              <p>
                <span className="text-slate-500">{tx.educationLabel}</span>{" "}
                <span className="font-medium capitalize">{educationLabel(detail.education)}</span>
              </p>
              <p>
                <span className="text-slate-500">{tx.incomeLabel}</span>{" "}
                <span className="font-medium capitalize">{incomeLabel(detail.income_level)}</span>
              </p>
            </div>
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {tx.predictionHistory}
              </p>
              {detail.prediction_history && detail.prediction_history.length > 0 ? (
                <div className="table-wrap rounded-lg border border-slate-100">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{tx.colDate}</th>
                        <th>{tx.colLevel}</th>
                        <th>{tx.colProbability}</th>
                        <th>{tx.colHorizon}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.prediction_history.map((item) => (
                        <tr key={item.id}>
                          <td>{formatDate(item.created_at)}</td>
                          <td>{riskLabel(item.risk_level)}</td>
                          <td>{formatPct(item.probability)}</td>
                          <td>{item.horizon_years} {tx.years}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-500">
                  {tx.noPredictions}
                </p>
              )}
            </div>
            {detail.notes && (
              <div className="rounded-lg border border-slate-100 p-3 text-sm text-slate-600">{detail.notes}</div>
            )}
            <p className="text-[10px] leading-relaxed text-slate-400">
              <Stethoscope className="mr-1 inline h-3 w-3" />
              {tx.researchNote}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
