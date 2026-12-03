import { useEffect, useState } from "react";
import {
  Activity,
  BookOpen,
  Boxes,
  BrainCircuit,
  Database,
  FileText,
  Lock,
  Server,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { api } from "../lib/api";
import { useI18n, usePageMessages } from "../i18n/I18nContext";
import { Badge, DemoNotice, PageHeader } from "../components/ui";

interface Info {
  app: string;
  version: string;
  environment: string;
  database: string;
  capabilities: Record<string, boolean | string>;
  counts: Record<string, number>;
  risk_thresholds: { low_max: number; high_min: number; note: string };
  prediction_horizon_years: number;
}

interface Limitations {
  items: string[];
  responsible_use: string;
}

const M = {
  es: {
    eyebrow: "Documentación",
    title: "Arquitectura, metodología y uso responsable",
    description:
      "Referencia técnica de la plataforma: alcance, modelos, diccionario de datos, métricas, controles de seguridad y límites explícitos.",
    demoPrefix: "CARDIOAI es una plataforma de ",
    demoStrong: "investigación y docencia",
    demoSuffix:
      ". No es un dispositivo médico, no emite diagnósticos y no sustituye la evaluación de un profesional de la salud.",
    tabOverview: "Visión general",
    tabModels: "Modelos y validación",
    tabData: "Datos y métricas",
    tabSecurity: "Seguridad y gobernanza",
    tabDeploy: "Despliegue e integraciones",
    badgeDemo: "demo",

    statPatients: "Pacientes",
    statPatientsHint: "Registros activos de la cohorte demo",
    statModels: "Modelos listos",
    statModelsHint: "Cinco enfoques experimentales",
    statPredictions: "Predicciones",
    statPredictionsHint: "Inferencias registradas",
    statHorizon: "Horizonte",
    statHorizonHint: "Ventana de predicción configurada",
    years: "{n} años",

    purposeTitle: "Propósito",
    purposeText:
      "Integrar factores clínicos, conductuales y socioambientales en un flujo reproducible de predicción del riesgo cardiovascular a 10 años, con validación temporal y territorial, explicabilidad local y gobernanza de datos. El objetivo es demostrar la arquitectura completa y documentar sus límites, no producir evidencia clínica.",
    modulesTitle: "Módulos",
    modules: [
      "Autenticación y roles",
      "Dashboard operacional",
      "Datasets y calidad",
      "Pacientes seudonimizados",
      "Entrenamiento y MLOps",
      "Predicción individual y por lote",
      "Explicabilidad SHAP / atención",
      "Análisis territorial",
      "Reportes PDF / DOCX / XLSX",
      "Auditoría append-only",
      "Alertas y notificaciones",
      "Asistente documental RAG",
    ],
    limitationsTitle: "Limitaciones declaradas",
    limitations: [
      "CARDIOAI genera una cohorte de demostración y permite registrar el archivo docente observado de Framingham. El origen de cada resultado depende del dataset usado para entrenar el modelo; registre y compruebe su procedencia.",
      "Las métricas de los modelos no constituyen evidencia clínica ni han sido validadas por pares.",
      "Los umbrales de riesgo (bajo/moderado/alto) son configurables y de demostración; no provienen de una guía clínica validada para esta población.",
      "La validación depende de las variables disponibles. Framingham no contiene año de cohorte y procede de una sola región: no permite validación temporal ni geográfica; tampoco sustituye validación externa.",
      "No se ha realizado recalibración local ni análisis de equidad que permita sustentar uso asistencial.",
      "La recuperación de contraseña no envía correo automático: requiere intervención administrativa.",
      "La revocación de sesiones JWT no está implementada del lado servidor; el token expira según configuración.",
      "La integración con n8n, MinIO, MLflow y un LLM requiere credenciales y servicios externos; se entregan flujos y configuración, no credenciales.",
      "Las concentraciones de PM2.5 del modo demo son ilustrativas; para uso real deben provenir de fuentes oficiales con licencia.",
      "El sistema no reemplaza la evaluación de un profesional de la salud ni debe usarse para decisiones asistenciales.",
    ],
    responsibleUse:
      "Use la plataforma para investigación, docencia y evaluación metodológica. Documente siempre la procedencia de los datos, la versión del modelo y las limitaciones antes de comunicar resultados.",

    modelsHeading: "Cinco enfoques de modelado",
    modelsSubtitle: "Clasificación, supervivencia e híbridos sobre el mismo esquema de variables.",
    colApproach: "Enfoque",
    colFamily: "Familia",
    colDescription: "Descripción",
    algorithms: [
      ["Random Forest", "Clasificación", "Bosque aleatorio con búsqueda de hiperparámetros y calibración por umbral."],
      ["XGBoost", "Clasificación", "Gradient boosting con regularización para evento a 10 años."],
      ["Cox PH", "Supervivencia", "Riesgos proporcionales con línea base de Breslow y penalización."],
      ["XGBoost-Cox", "Híbrido", "XGBoost estima el predictor lineal y Cox calibra la supervivencia."],
      ["LSTM-Attention-Cox", "Profundo", "Secuencias longitudinales de visitas con atención temporal y pérdida de Cox."],
    ],
    validationTitle: "Estrategia de validación",
    validationSteps: [
      {
        lead: "1. Temporal.",
        text: "Cuando existe cohort_year, las cohortes más recientes (cuantil 80) se reservan como prueba; Framingham no tiene esa variable y no permite esta evaluación.",
      },
      {
        lead: "2. Geográfica.",
        text: "Solo es posible si los datos contienen más de una región con tamaño suficiente. Framingham contiene una sola región y no permite evaluar transporte territorial.",
      },
      {
        lead: "3. Interna.",
        text: "Optuna y el umbral operativo se calculan solo en entrenamiento/validación interna.",
      },
      {
        lead: "4. Agrupada.",
        text: "La validación cruzada agrupa por región para evitar fuga de información territorial.",
      },
      {
        lead: "5. Selección.",
        text: "El modelo activo se elige por AUC-ROC temporal; es una convención de demostración.",
      },
    ],
    explainTitle: "Explicabilidad",
    explainItems: [
      {
        lead: "Árboles:",
        text: "TreeSHAP sobre el pipeline transformado; contribuciones agregadas por variable original.",
      },
      {
        lead: "Supervivencia:",
        text: "KernelSHAP sobre la función de riesgo, con fondo de entrenamiento y columnas estandarizadas.",
      },
      {
        lead: "LSTM:",
        text: "atención temporal por visita y oclusión por variable; se informa explícitamente que no es SHAP clásico.",
      },
    ],
    explainNote:
      "Las explicaciones describen el comportamiento del modelo. No implican causalidad ni justifican decisiones clínicas por sí solas.",
    hyperTitle: "Hiperparámetros y artefactos",
    hyperText:
      "Cada ejecución guarda un artefacto joblib con el pipeline o los objetos de supervivencia, el umbral, las medias/desviaciones y el mapa de variables. Los parámetros óptimos de Optuna, la duración, las filas de entrenamiento/prueba y las métricas quedan en la tabla de ejecuciones. Si MLflow está habilitado, se registran parámetros, métricas y artefacto.",
    trainComment: "# Entrenamiento",
    compareComment: "# Comparación y activación",
    predictComment: "# Predicción individual",

    dataDictTitle: "Diccionario de variables",
    dataDictSubtitle: "Esquema mínimo para cargas y entrenamiento.",
    colVariables: "Variable(s)",
    colDomain: "Dominio",
    variables: [
      ["age, sex", "Demográfico", "Edad y sexo registrado."],
      ["region, urban", "Territorial", "Región agregada y residencia urbana/rural."],
      ["education, income_level", "Socioeconómico", "Máximo nivel educativo y estrato de ingreso declarado."],
      ["smoking, alcohol_units", "Conductual", "Tabaquismo y unidades de alcohol por semana."],
      ["physical_activity_min, stress_level", "Conductual / psicológico", "Actividad moderada semanal y estrés percibido (1-10)."],
      ["bmi, systolic_bp, diastolic_bp", "Clínico", "IMC y presión arterial en reposo."],
      ["cholesterol_total, hdl, glucose", "Clínico", "Perfil lipídico y glucosa en ayunas."],
      ["diabetes, hypertension, family_history", "Clínico", "Diagnósticos previos y antecedente familiar."],
      ["pm25, green_space", "Ambiental", "Material particulado y cobertura verde del entorno."],
      ["event, followup_years", "Desenlace", "Evento cardiovascular y tiempo de seguimiento/censura."],
      ["cohort_year", "Temporal", "Año de cohorte para la validación temporal."],
    ],
    metricsTitle: "Métricas reportadas",
    metrics: [
      ["AUC-ROC", "Discriminación global; métrica principal de comparación temporal."],
      ["AUC-PR", "Útil con prevalencias bajas; resume precisión y exhaustividad."],
      ["Sensibilidad / especificidad", "Rendimiento en el umbral operativo elegido."],
      ["F1 y MCC", "Equilibrio entre clases y correlación robusta ante desbalance."],
      ["Brier", "Error cuadrático medio de las probabilidades; calibración global."],
      ["Calibración por deciles", "Compara probabilidad estimada y frecuencia observada."],
      ["Pendiente de calibración", "Desviación de la calibración perfecta (valor ideal 1)."],
      ["DCA", "Utilidad clínica neta a través de umbrales de decisión."],
      ["C-index", "Discriminación para modelos de supervivencia."],
      ["IC bootstrap", "Intervalo de confianza del AUC por remuestreo."],
    ],
    demoCohortStrong: "Cohorte generada para demostración.",
    demoCohortText:
      "La cohorte de 1.200 registros se genera con semilla fija 42 y un predictor lineal ilustrativo. No proviene de historias clínicas, encuestas poblacionales ni registros oficiales. Las prevalencias y asociaciones son artificiales y no deben citarse como hallazgos.",
    observedStrong: "Dataset observado disponible.",
    observedText:
      "CARDIOAI admite registrar el archivo docente desidentificado derivado de Framingham (4.240 participantes; desenlace TenYearCHD). Se descarga desde un espejo de GitHub; la referencia canónica es BioLINCC/NHLBI. SHA-256 verifica la integridad del archivo, no su procedencia. No se incluye en el repositorio ni se importa automáticamente en una instalación nueva. Registrar el dataset no entrena ni activa un modelo. No contiene año de cohorte ni varias regiones, y no aporta HDL, actividad física, alcohol, ingreso, antecedente familiar, PM2.5, espacio verde, estrés, residencia urbana ni visitas longitudinales; esas variables se conservan como no disponibles. El seguimiento es fijo a 10 años, sin tiempos individuales de censura; el C-index no es informativo.",
    thresholdsTitle: "Umbrales de estratificación",
    thresholdLow: "Bajo: probabilidad < {low}%",
    thresholdModerate: "Moderado: entre {low}% y {high}%",
    thresholdHigh: "Alto: ≥ {high}%",
    thresholdNote: "Umbrales de demostración configurables; requieren validación clínica antes de uso real.",

    controlsTitle: "Controles implementados",
    controls: [
      "Autenticación JWT con access y refresh token; expiración configurable.",
      "Contraseñas con bcrypt (coste 12) y política de fortaleza.",
      "Autorización por rol y módulo en cada endpoint.",
      "Desactivación lógica de usuarios y pacientes; no borrado destructivo.",
      "Auditoría append-only sin endpoints de edición o eliminación.",
      "Cabeceras de seguridad, CORS restringido y Cache-Control en API.",
      "Validación de esquema y límites de tamaño en cargas.",
      "Checksum SHA-256 de datasets y registro de descargas.",
    ],
    limitsTitle: "Límites y deuda técnica",
    limits: [
      "La revocación de JWT no está implementada del lado servidor.",
      "No hay MFA ni integración con SSO institucional.",
      "La recuperación de contraseña requiere intervención administrativa.",
      "SQLite es el valor por defecto; PostgreSQL/PostGIS es opcional.",
      "MinIO, n8n, LangFlow y MLflow requieren servicios/credenciales externas.",
      "No se ha ejecutado una auditoría de seguridad externa.",
    ],
    rolesTitle: "Roles",
    roles: [
      ["Superadministrador", "Control total, incluida la creación de otros superadministradores."],
      ["Administrador", "Operación, usuarios y configuración; no crea superadministradores."],
      ["Investigador", "Datos, modelos, predicciones, reportes y lectura de auditoría."],
      ["Profesional de salud", "Registros y predicciones; sin administración de usuarios."],
      ["Analista de datos", "Datasets, modelos y analítica; sin gestión de usuarios."],
      ["Auditor", "Lectura de bitácora, reportes y métricas; sin escritura clínica."],
    ],
    goodPracticesTitle: "Buenas prácticas de uso",
    goodPracticesText:
      "No cargue datos personales identificables. Use seudónimos y mantenga la llave de reidentificación fuera de la plataforma. Documente procedencia, versión del dataset, versión del modelo y fecha de cada análisis. Comunique si los datos fueron generados para demostración o son observados, su procedencia y la incertidumbre de las estimaciones. No use los resultados para decisiones asistenciales sin validación externa, recalibración local y supervisión profesional.",

    deployTitle: "Arquitectura de despliegue",
    deployIntro:
      "El backend FastAPI sirve la API y, si existe, el build estático del frontend. En desarrollo, Vite corre en el puerto 5173 y redirige ",
    deployAfterApi:
      " a 127.0.0.1:8000. La base por defecto es SQLite; para PostgreSQL/PostGIS configure ",
    deployAfterDb: ". Los artefactos se guardan en ",
    deployAfterModels: " y los reportes en ",
    deployEnd: ".",
    backendComment: "# Backend",
    frontendComment: "# Frontend",
    dockerComment: "# Docker Compose (infraestructura opcional)",
    endpointsTitle: "Endpoints principales",
    servicesTitle: "Servicios opcionales",
    services: [
      {
        lead: "PostgreSQL/PostGIS",
        text: "cambiar DATABASE_URL y habilitar la extensión para análisis territorial avanzado.",
      },
      {
        lead: "MLflow",
        text: "activar MLFLOW_ENABLED y definir el tracking URI para registrar experimentos.",
      },
      {
        lead: "n8n",
        text: "flujos de alertas y reportes programados; requiere instancia y webhook.",
      },
      {
        lead: "LangFlow / LLM",
        text: "redacción sobre contexto recuperado; nunca sustituye al modelo predictivo.",
      },
      {
        lead: "MinIO",
        text: "almacenamiento S3 compatible para artefactos y reportes.",
      },
    ],
    integrationsNote:
      "Las integraciones se entregan como configuración y flujos; no incluyen credenciales ni servicios aprovisionados.",
    envStrong: "Variables de entorno relevantes:",
    envList:
      "SECRET_KEY, DATABASE_URL, CORS_ORIGINS, ADMIN_PASSWORD, SEED_DEMO_DATA, RISK_LOW_MAX, RISK_HIGH_MIN, PREDICTION_HORIZON_YEARS, ML_TRIALS, ML_CV_FOLDS, MLFLOW_ENABLED, MLFLOW_TRACKING_URI, LLM_PROVIDER, OPENAI_API_KEY. Consulte",
    envEnd: ".",
  },
  en: {
    eyebrow: "Documentation",
    title: "Architecture, methodology and responsible use",
    description:
      "Technical reference for the platform: scope, models, data dictionary, metrics, security controls and explicit limits.",
    demoPrefix: "CARDIOAI is a ",
    demoStrong: "research and teaching",
    demoSuffix:
      " platform. It is not a medical device, does not issue diagnoses and does not replace the assessment of a health professional.",
    tabOverview: "Overview",
    tabModels: "Models and validation",
    tabData: "Data and metrics",
    tabSecurity: "Security and governance",
    tabDeploy: "Deployment and integrations",
    badgeDemo: "demo",

    statPatients: "Patients",
    statPatientsHint: "Active records in the demo cohort",
    statModels: "Ready models",
    statModelsHint: "Five experimental approaches",
    statPredictions: "Predictions",
    statPredictionsHint: "Recorded inferences",
    statHorizon: "Horizon",
    statHorizonHint: "Configured prediction window",
    years: "{n} years",

    purposeTitle: "Purpose",
    purposeText:
      "Integrate clinical, behavioral and socio-environmental factors into a reproducible 10-year cardiovascular risk prediction pipeline, with temporal and territorial validation, local explainability and data governance. The goal is to demonstrate the complete architecture and document its limits, not to produce clinical evidence.",
    modulesTitle: "Modules",
    modules: [
      "Authentication and roles",
      "Operational dashboard",
      "Datasets and quality",
      "Pseudonymized patients",
      "Training and MLOps",
      "Single and batch prediction",
      "SHAP / attention explainability",
      "Territorial analysis",
      "PDF / DOCX / XLSX reports",
      "Append-only audit",
      "Alerts and notifications",
      "RAG document assistant",
    ],
    limitationsTitle: "Declared limitations",
    limitations: [
      "CARDIOAI generates a demo cohort and supports registering the observed Framingham teaching file. Result provenance depends on the dataset used to train each model; record and verify its source.",
      "Model metrics do not constitute clinical evidence and have not been peer reviewed.",
      "Risk thresholds (low/moderate/high) are configurable and for demonstration; they do not come from a clinical guideline validated for this population.",
      "Validation depends on available variables. Framingham has no cohort year and comes from a single region: it does not support temporal or geographic validation and this does not replace external validation.",
      "No local recalibration or equity analysis supporting clinical use has been performed.",
      "Password recovery does not send automatic email: it requires administrative intervention.",
      "Server-side JWT session revocation is not implemented; the token expires according to configuration.",
      "Integration with n8n, MinIO, MLflow and an LLM requires external credentials and services; flows and configuration are provided, not credentials.",
      "PM2.5 concentrations in demo mode are illustrative; for real use they must come from licensed official sources.",
      "The system does not replace the assessment of a health professional and must not be used for care decisions.",
    ],
    responsibleUse:
      "Use the platform for research, teaching and methodological evaluation. Always document data provenance, model version and limitations before communicating results.",

    modelsHeading: "Five modeling approaches",
    modelsSubtitle: "Classification, survival and hybrids on the same variable schema.",
    colApproach: "Approach",
    colFamily: "Family",
    colDescription: "Description",
    algorithms: [
      ["Random Forest", "Classification", "Random forest with hyperparameter search and threshold calibration."],
      ["XGBoost", "Classification", "Gradient boosting with regularization for the 10-year event."],
      ["Cox PH", "Survival", "Proportional hazards with Breslow baseline and penalization."],
      ["XGBoost-Cox", "Hybrid", "XGBoost estimates the linear predictor and Cox calibrates survival."],
      ["LSTM-Attention-Cox", "Deep", "Longitudinal visit sequences with temporal attention and Cox loss."],
    ],
    validationTitle: "Validation strategy",
    validationSteps: [
      {
        lead: "1. Temporal.",
        text: "When cohort_year is available, the most recent cohorts (80th quantile) are held out as test; Framingham lacks this variable and cannot support this evaluation.",
      },
      {
        lead: "2. Geographic.",
        text: "Only possible when data contain multiple sufficiently large regions. Framingham contains one region and cannot assess geographic transport.",
      },
      {
        lead: "3. Internal.",
        text: "Optuna and the operating threshold are computed only on training/internal validation.",
      },
      {
        lead: "4. Grouped.",
        text: "Cross-validation groups by region to avoid territorial information leakage.",
      },
      {
        lead: "5. Selection.",
        text: "The active model is chosen by temporal AUC-ROC; this is a demonstration convention.",
      },
    ],
    explainTitle: "Explainability",
    explainItems: [
      {
        lead: "Trees:",
        text: "TreeSHAP on the transformed pipeline; contributions aggregated by original variable.",
      },
      {
        lead: "Survival:",
        text: "KernelSHAP on the risk function, with training background and standardized columns.",
      },
      {
        lead: "LSTM:",
        text: "temporal attention per visit and variable occlusion; it is explicitly reported as not classic SHAP.",
      },
    ],
    explainNote:
      "Explanations describe model behavior. They do not imply causality or justify clinical decisions on their own.",
    hyperTitle: "Hyperparameters and artifacts",
    hyperText:
      "Each run stores a joblib artifact with the pipeline or survival objects, the threshold, means/standard deviations and the variable map. Optuna's optimal parameters, duration, training/test rows and metrics are recorded in the runs table. If MLflow is enabled, parameters, metrics and the artifact are logged.",
    trainComment: "# Training",
    compareComment: "# Comparison and activation",
    predictComment: "# Individual prediction",

    dataDictTitle: "Variable dictionary",
    dataDictSubtitle: "Minimum schema for uploads and training.",
    colVariables: "Variable(s)",
    colDomain: "Domain",
    variables: [
      ["age, sex", "Demographic", "Recorded age and sex."],
      ["region, urban", "Territorial", "Aggregated region and urban/rural residence."],
      ["education, income_level", "Socioeconomic", "Highest education level and self-reported income stratum."],
      ["smoking, alcohol_units", "Behavioral", "Smoking and alcohol units per week."],
      ["physical_activity_min, stress_level", "Behavioral / psychological", "Weekly moderate activity and perceived stress (1-10)."],
      ["bmi, systolic_bp, diastolic_bp", "Clinical", "BMI and resting blood pressure."],
      ["cholesterol_total, hdl, glucose", "Clinical", "Lipid profile and fasting glucose."],
      ["diabetes, hypertension, family_history", "Clinical", "Previous diagnoses and family history."],
      ["pm25, green_space", "Environmental", "Particulate matter and surrounding green coverage."],
      ["event, followup_years", "Outcome", "Cardiovascular event and follow-up/censoring time."],
      ["cohort_year", "Temporal", "Cohort year for temporal validation."],
    ],
    metricsTitle: "Reported metrics",
    metrics: [
      ["AUC-ROC", "Global discrimination; main metric for temporal comparison."],
      ["AUC-PR", "Useful at low prevalence; summarizes precision and recall."],
      ["Sensitivity / specificity", "Performance at the selected operating threshold."],
      ["F1 and MCC", "Class balance and robust correlation under imbalance."],
      ["Brier", "Mean squared error of probabilities; global calibration."],
      ["Calibration by deciles", "Compares estimated probability and observed frequency."],
      ["Calibration slope", "Deviation from perfect calibration (ideal value 1)."],
      ["DCA", "Net clinical utility across decision thresholds."],
      ["C-index", "Discrimination for survival models."],
      ["Bootstrap CI", "Confidence interval of AUC by resampling."],
    ],
    demoCohortStrong: "Demo-generated cohort.",
    demoCohortText:
      "The 1,200-record cohort is generated with a fixed seed of 42 and an illustrative linear predictor. It does not come from medical records, population surveys or official registries. Prevalences and associations are artificial and should not be cited as findings.",
    observedStrong: "Observed dataset supported.",
    observedText:
      "CARDIOAI supports registering a de-identified teaching file derived from Framingham (4,240 participants; TenYearCHD outcome). It is downloaded from a GitHub mirror; BioLINCC/NHLBI is the canonical reference. SHA-256 verifies file integrity, not provenance. The file is not included in the repository or imported automatically into a new installation. Registering it does not train or activate a model. It has no cohort year and only one region, and does not provide HDL, physical activity, alcohol, income, family history, PM2.5, green space, stress, urban residence or longitudinal visits; these variables remain unavailable. Follow-up is fixed at 10 years, without individual censoring times, so the C-index is not informative.",
    thresholdsTitle: "Stratification thresholds",
    thresholdLow: "Low: probability < {low}%",
    thresholdModerate: "Moderate: between {low}% and {high}%",
    thresholdHigh: "High: ≥ {high}%",
    thresholdNote:
      "Demonstration thresholds are configurable; they require clinical validation before real use.",

    controlsTitle: "Implemented controls",
    controls: [
      "JWT authentication with access and refresh tokens; configurable expiration.",
      "Passwords with bcrypt (cost 12) and a strength policy.",
      "Role- and module-based authorization on every endpoint.",
      "Logical deactivation of users and patients; no destructive deletion.",
      "Append-only audit with no edit or delete endpoints.",
      "Security headers, restricted CORS and Cache-Control on the API.",
      "Schema validation and size limits on uploads.",
      "SHA-256 checksum of datasets and download logging.",
    ],
    limitsTitle: "Limits and technical debt",
    limits: [
      "Server-side JWT revocation is not implemented.",
      "There is no MFA or institutional SSO integration.",
      "Password recovery requires administrative intervention.",
      "SQLite is the default; PostgreSQL/PostGIS is optional.",
      "MinIO, n8n, LangFlow and MLflow require external services/credentials.",
      "No external security audit has been performed.",
    ],
    rolesTitle: "Roles",
    roles: [
      ["Super administrator", "Full control, including creating other super administrators."],
      ["Administrator", "Operations, users and configuration; does not create super administrators."],
      ["Researcher", "Data, models, predictions, reports and audit read access."],
      ["Health professional", "Records and predictions; no user administration."],
      ["Data analyst", "Datasets, models and analytics; no user management."],
      ["Auditor", "Read access to audit log, reports and metrics; no clinical write access."],
    ],
    goodPracticesTitle: "Good usage practices",
    goodPracticesText:
      "Do not upload personally identifiable data. Use pseudonyms and keep the re-identification key outside the platform. Document provenance, dataset version, model version and the date of each analysis. State whether data were generated for demonstration or are observed, their provenance and the uncertainty of estimates. Do not use the results for care decisions without external validation, local recalibration and professional oversight.",

    deployTitle: "Deployment architecture",
    deployIntro:
      "The FastAPI backend serves the API and, if present, the static frontend build. In development, Vite runs on port 5173 and proxies ",
    deployAfterApi:
      " to 127.0.0.1:8000. The default database is SQLite; for PostgreSQL/PostGIS configure ",
    deployAfterDb: ". Artifacts are stored in ",
    deployAfterModels: " and reports in ",
    deployEnd: ".",
    backendComment: "# Backend",
    frontendComment: "# Frontend",
    dockerComment: "# Docker Compose (optional infrastructure)",
    endpointsTitle: "Main endpoints",
    servicesTitle: "Optional services",
    services: [
      {
        lead: "PostgreSQL/PostGIS",
        text: "change DATABASE_URL and enable the extension for advanced territorial analysis.",
      },
      {
        lead: "MLflow",
        text: "enable MLFLOW_ENABLED and set the tracking URI to log experiments.",
      },
      {
        lead: "n8n",
        text: "alert and scheduled report flows; requires an instance and webhook.",
      },
      {
        lead: "LangFlow / LLM",
        text: "drafting over retrieved context; never replaces the predictive model.",
      },
      {
        lead: "MinIO",
        text: "S3-compatible storage for artifacts and reports.",
      },
    ],
    integrationsNote:
      "Integrations are delivered as configuration and flows; they do not include credentials or provisioned services.",
    envStrong: "Relevant environment variables:",
    envList:
      "SECRET_KEY, DATABASE_URL, CORS_ORIGINS, ADMIN_PASSWORD, SEED_DEMO_DATA, RISK_LOW_MAX, RISK_HIGH_MIN, PREDICTION_HORIZON_YEARS, ML_TRIALS, ML_CV_FOLDS, MLFLOW_ENABLED, MLFLOW_TRACKING_URI, LLM_PROVIDER, OPENAI_API_KEY. See",
    envEnd: ".",
  },
};

export default function DocsPage() {
  const tx = usePageMessages(M);
  const { lang } = useI18n();
  const [info, setInfo] = useState<Info | null>(null);
  const [limitations, setLimitations] = useState<Limitations | null>(null);
  const [tab, setTab] = useState<"overview" | "models" | "data" | "security" | "deploy">("overview");

  useEffect(() => {
    api.get<Info>("/system/info").then(setInfo).catch(() => undefined);
    api.get<Limitations>("/system/limitations").then(setLimitations).catch(() => undefined);
  }, []);

  const limitationItems = lang === "en" ? tx.limitations : limitations?.items ?? [];
  const responsibleUse = lang === "en" ? tx.responsibleUse : limitations?.responsible_use;
  const thresholdNote = lang === "en" ? tx.thresholdNote : info?.risk_thresholds.note;
  const lowThreshold = (info?.risk_thresholds.low_max ?? 0.1) * 100;
  const highThreshold = (info?.risk_thresholds.high_min ?? 0.25) * 100;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={tx.eyebrow}
        title={tx.title}
        description={tx.description}
        actions={<Badge tone="warning">v{info?.version ?? "1.0.0"} · {tx.badgeDemo}</Badge>}
      />

      <DemoNotice>
        {tx.demoPrefix}<strong>{tx.demoStrong}</strong>{tx.demoSuffix}
      </DemoNotice>

      <div className="flex flex-wrap gap-1.5">
        {([
          ["overview", tx.tabOverview],
          ["models", tx.tabModels],
          ["data", tx.tabData],
          ["security", tx.tabSecurity],
          ["deploy", tx.tabDeploy],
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

      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {[
              [tx.statPatients, info?.counts?.patients ?? "—", tx.statPatientsHint],
              [tx.statModels, info?.counts?.models ?? "—", tx.statModelsHint],
              [tx.statPredictions, info?.counts?.predictions ?? "—", tx.statPredictionsHint],
              [tx.statHorizon, tx.years.replace("{n}", String(info?.prediction_horizon_years ?? 10)), tx.statHorizonHint],
            ].map(([label, value, hint]) => (
              <div key={String(label)} className="card p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-bold text-ink">{value}</p>
                <p className="mt-1 text-[11px] text-slate-500">{hint}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card p-5">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-accent-600" />
                <h2 className="text-sm font-bold text-ink">{tx.purposeTitle}</h2>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {tx.purposeText}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {["FastAPI", "React + TypeScript", "Scikit-learn", "XGBoost", "lifelines", "SHAP", "Optuna", "SQLite / PostgreSQL", "Docker"].map((item) => (
                  <Badge key={item} tone="neutral">{item}</Badge>
                ))}
              </div>
            </section>

            <section className="card p-5">
              <div className="flex items-center gap-2">
                <Boxes className="h-4 w-4 text-accent-600" />
                <h2 className="text-sm font-bold text-ink">{tx.modulesTitle}</h2>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
                {tx.modules.map((item) => (
                  <p key={item} className="flex items-start gap-1.5">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-500" />
                    {item}
                  </p>
                ))}
              </div>
            </section>
          </div>

          <section className="card p-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-amber-600" />
              <h2 className="text-sm font-bold text-ink">{tx.limitationsTitle}</h2>
            </div>
            <ul className="mt-2 space-y-1.5">
              {limitationItems.map((item) => (
                <li key={item} className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-600">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                  {item}
                </li>
              ))}
            </ul>
            {responsibleUse && (
              <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                {responsibleUse}
              </p>
            )}
          </section>
        </div>
      )}

      {tab === "models" && (
        <div className="space-y-4">
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="text-sm font-bold text-ink">{tx.modelsHeading}</h2>
                <p className="text-xs text-slate-500">{tx.modelsSubtitle}</p>
              </div>
              <BrainCircuit className="h-4 w-4 text-slate-400" />
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{tx.colApproach}</th>
                    <th>{tx.colFamily}</th>
                    <th>{tx.colDescription}</th>
                  </tr>
                </thead>
                <tbody>
                  {tx.algorithms.map(([name, family, description]) => (
                    <tr key={name}>
                      <td className="font-semibold text-ink">{name}</td>
                      <td><Badge tone="info">{family}</Badge></td>
                      <td className="text-[11px] leading-relaxed">{description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card p-5">
              <h2 className="text-sm font-bold text-ink">{tx.validationTitle}</h2>
              <ol className="mt-2 space-y-2 text-[11px] leading-relaxed text-slate-600">
                {tx.validationSteps.map((step) => (
                  <li key={step.lead}><strong>{step.lead}</strong> {step.text}</li>
                ))}
              </ol>
            </section>
            <section className="card p-5">
              <h2 className="text-sm font-bold text-ink">{tx.explainTitle}</h2>
              <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-slate-600">
                {tx.explainItems.map((item) => (
                  <p key={item.lead}><strong>{item.lead}</strong> {item.text}</p>
                ))}
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-slate-500">
                  {tx.explainNote}
                </p>
              </div>
            </section>
          </div>

          <section className="card p-5">
            <h2 className="text-sm font-bold text-ink">{tx.hyperTitle}</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
              {tx.hyperText}
            </p>
            <pre className="mt-3 overflow-x-auto rounded-lg bg-navy-950 p-3 text-[10px] leading-relaxed text-navy-100">
{`${tx.trainComment}
POST /api/models/train
{ "dataset_id": null, "trials": 8 }

${tx.compareComment}
GET  /api/models/compare
POST /api/models/{id}/activate

${tx.predictComment}
POST /api/predictions
{ "age": 58, "sex": "F", "region": "Bogotá D.C.", ... }`}
            </pre>
          </section>
        </div>
      )}

      {tab === "data" && (
        <div className="space-y-4">
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="text-sm font-bold text-ink">{tx.dataDictTitle}</h2>
                <p className="text-xs text-slate-500">{tx.dataDictSubtitle}</p>
              </div>
              <Database className="h-4 w-4 text-slate-400" />
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{tx.colVariables}</th>
                    <th>{tx.colDomain}</th>
                    <th>{tx.colDescription}</th>
                  </tr>
                </thead>
                <tbody>
                  {tx.variables.map(([name, domain, description]) => (
                    <tr key={name}>
                      <td className="font-mono text-[11px] font-semibold text-ink">{name}</td>
                      <td><Badge tone="neutral">{domain}</Badge></td>
                      <td className="text-[11px]">{description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="text-sm font-bold text-ink">{tx.metricsTitle}</h2>
            <div className="mt-3 grid gap-2 md:grid-cols-2">
              {tx.metrics.map(([name, description]) => (
                <div key={name} className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                  <p className="text-xs font-semibold text-ink">{name}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{description}</p>
                </div>
              ))}
            </div>
          </section>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-[11px] leading-relaxed text-amber-900">
            <strong>{tx.demoCohortStrong}</strong> {tx.demoCohortText}
          </div>
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-[11px] leading-relaxed text-sky-900">
            <strong>{tx.observedStrong}</strong> {tx.observedText}
          </div>

          <section className="card p-5">
            <h2 className="text-sm font-bold text-ink">{tx.thresholdsTitle}</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
              {tx.thresholdLow.replace("{low}", String(lowThreshold))} ·{" "}
              {tx.thresholdModerate.replace("{low}", String(lowThreshold)).replace("{high}", String(highThreshold))} ·{" "}
              {tx.thresholdHigh.replace("{high}", String(highThreshold))}.
            </p>
            <p className="mt-2 text-[10px] text-slate-500">{thresholdNote}</p>
          </section>
        </div>
      )}

      {tab === "security" && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card p-5">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-ink">{tx.controlsTitle}</h2>
              </div>
              <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-slate-600">
                {tx.controls.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </section>
            <section className="card p-5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-amber-600" />
                <h2 className="text-sm font-bold text-ink">{tx.limitsTitle}</h2>
              </div>
              <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-slate-600">
                {tx.limits.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </section>
          </div>

          <section className="card p-5">
            <h2 className="text-sm font-bold text-ink">{tx.rolesTitle}</h2>
            <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {tx.roles.map(([role, description]) => (
                <div key={role} className="rounded-lg border border-slate-100 bg-slate-50/50 p-3">
                  <p className="text-xs font-bold text-ink">{role}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{description}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="card p-5">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-accent-600" />
              <h2 className="text-sm font-bold text-ink">{tx.goodPracticesTitle}</h2>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
              {tx.goodPracticesText}
            </p>
          </section>
        </div>
      )}

      {tab === "deploy" && (
        <div className="space-y-4">
          <section className="card p-5">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-accent-600" />
              <h2 className="text-sm font-bold text-ink">{tx.deployTitle}</h2>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
              {tx.deployIntro}<code>/api</code>{tx.deployAfterApi}<code>DATABASE_URL</code>{tx.deployAfterDb}
              <code>data/models</code>{tx.deployAfterModels}<code>data/reports</code>{tx.deployEnd}
            </p>
            <pre className="mt-3 overflow-x-auto rounded-lg bg-navy-950 p-3 text-[10px] leading-relaxed text-navy-100">
{`${tx.backendComment}
python -m venv .venv
.venv\\Scripts\\pip install -r requirements.txt
.venv\\Scripts\\uvicorn backend.app.main:app --host 127.0.0.1 --port 8000

${tx.frontendComment}
cd frontend
npm install
npm run build

${tx.dockerComment}
docker compose up -d`}
            </pre>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card p-5">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-accent-600" />
                <h2 className="text-sm font-bold text-ink">{tx.endpointsTitle}</h2>
              </div>
              <div className="mt-2 space-y-1 font-mono text-[10px] text-slate-600">
                {[
                  "POST /api/auth/login",
                  "GET  /api/dashboard/summary",
                  "GET  /api/patients",
                  "GET  /api/datasets",
                  "POST /api/models/train",
                  "GET  /api/models/compare",
                  "POST /api/predictions",
                  "POST /api/predictions/batch",
                  "GET  /api/geo/regions",
                  "POST /api/reports",
                  "GET  /api/audit",
                  "POST /api/assistant/query",
                  "GET  /api/system/health",
                  "GET  /api/docs",
                ].map((endpoint) => (
                  <p key={endpoint} className="rounded bg-slate-50 px-2 py-1">{endpoint}</p>
                ))}
              </div>
            </section>

            <section className="card p-5">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-accent-600" />
                <h2 className="text-sm font-bold text-ink">{tx.servicesTitle}</h2>
              </div>
              <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-slate-600">
                {tx.services.map((service) => (
                  <p key={service.lead}><strong>{service.lead}:</strong> {service.text}</p>
                ))}
              </div>
              <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[10px] text-slate-500">
                {tx.integrationsNote}
              </p>
            </section>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-[11px] leading-relaxed text-sky-900">
            <strong>{tx.envStrong}</strong> {tx.envList}{" "}
            <code>.env.example</code>{tx.envEnd}
          </div>
        </div>
      )}
    </div>
  );
}
