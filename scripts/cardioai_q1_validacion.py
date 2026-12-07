#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CARDIOAI-Q1: validación interna reforzada de seis modelos de riesgo coronario a 10 años
(Framingham Heart Study, versión docente de acceso abierto, 4240 registros, 14 predictores).

Produce TODOS los valores marcados como [ACTUALIZAR CON SALIDA DEL SCRIPT: clave] en el
manuscrito. Salidas (carpeta --out):
  marcadores.json            clave -> texto ya formateado (coma decimal) que sustituye cada marcador
  resultados_numericos.json  valores numéricos sin formatear
  tabla_*.csv                tablas completas (material suplementario)
  hiperparametros_cv.csv     hiperparámetros elegidos en cada una de las 50 particiones externas
  fig2_roc.png, fig3_calibracion.png, fig4_curvas_decision.png
  registro_ejecucion.txt     versiones, semilla, tiempos

Diseño (resumen)
  A. Validación cruzada estratificada repetida 5 x 10 = 50 evaluaciones, con optimización Optuna
     (TPE + poda por mediana, --n-ensayos, 30-50) ANIDADA dentro de cada partición de entrenamiento.
     IC 95% de cada métrica: bootstrap a nivel de persona (2000 réplicas) sobre las predicciones
     fuera de muestra, promediando las 10 repeticiones en cada réplica.
     Comparación pareada: prueba t corregida de Nadeau-Bengio + ajuste de Holm (15 pares).
  B. Bootstrap corregido por optimismo (Harrell/Steyerberg), 500 réplicas, hiperparámetros fijos.
  C. Partición 80/20 (referencia secundaria): IC bootstrap de 2000 réplicas para los 6 modelos,
     DeLong + Holm, curvas de decisión, recalibración logística (intercepto y pendiente aprendidos
     con predicciones fuera de muestra del ENTRENAMIENTO y aplicados una sola vez al conjunto de
     prueba), sensibilidad a la imputación (mediana / MICE m=10 con reglas de Rubin / casos
     completos) en los 6 modelos, importancia por permutación.
  D. Cálculo de tamaño muestral de Riley et al. (2020).

Uso:
  python cardioai_q1_validacion.py --csv framingham.csv --out salida --modo completo --jobs 8
  python cardioai_q1_validacion.py --csv framingham.csv --out prueba --modo rapido   # humo (~minutos)
Requisitos: python>=3.10, numpy, pandas, scipy, scikit-learn, xgboost, lifelines, optuna, torch, matplotlib, joblib
"""
import argparse, json, os, sys, time, warnings, platform
import numpy as np, pandas as pd
from scipy.stats import rankdata, norm, t as tdist, chi2, spearmanr
from joblib import Parallel, delayed
from sklearn.model_selection import StratifiedKFold, RepeatedStratifiedKFold, train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.impute import SimpleImputer
from sklearn.experimental import enable_iterative_imputer  # noqa: F401
from sklearn.impute import IterativeImputer
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from xgboost import XGBClassifier, XGBRegressor
from lifelines import CoxPHFitter
import optuna
import torch, torch.nn as nn

warnings.filterwarnings("ignore")
optuna.logging.set_verbosity(optuna.logging.WARNING)

SEED = 42
MODELS = ["cox", "lr", "rf", "xgb", "xgbcox", "lstm"]
NOMBRE = {"cox": "Cox PH", "lr": "Regresión logística L2", "rf": "Bosque aleatorio",
          "xgb": "XGBoost", "xgbcox": "XGBoost-Cox", "lstm": "LSTM-Attention-Cox"}
FEATS = ["age", "male", "education", "currentSmoker", "cigsPerDay", "BPMeds", "prevalentHyp",
         "diabetes", "totChol", "sysBP", "diaBP", "BMI", "heartRate", "glucose"]  # 14 predictores
ES = {"age": "edad", "male": "sexo masculino", "education": "nivel educativo", "currentSmoker": "tabaquismo actual",
      "cigsPerDay": "cigarrillos por día", "BPMeds": "antihipertensivos", "prevalentHyp": "hipertensión",
      "diabetes": "diabetes", "totChol": "colesterol total", "sysBP": "PAS", "diaBP": "PAD", "BMI": "IMC",
      "heartRate": "frecuencia cardiaca", "glucose": "glucosa"}
THR = [0.10, 0.15, 0.20, 0.30]            # umbrales para beneficio neto
HORIZONTE = 10.0                          # seguimiento administrativo constante (años)
M = {}                                    # marcadores formateados
R = {}                                    # resultados numéricos


# ----------------------------------------------------------------------------- formato
def f(x, d=2):
    s = f"{x:.{d}f}".replace(".", ",")
    return s.replace("-", "−")

def fci(est, lo, hi, d=2):
    return f"{f(est, d)} ({f(lo, d)}-{f(hi, d)})"

def put(key, val):
    M[key] = val


# ----------------------------------------------------------------------------- métricas
def auc_fast(y, p):
    r = rankdata(p); n1 = y.sum(); n0 = len(y) - n1
    return (r[y == 1].sum() - n1 * (n1 + 1) / 2) / (n1 * n0)

def ap_fast(y, p):
    o = np.argsort(-p, kind="mergesort"); ys = y[o]
    prec = np.cumsum(ys) / np.arange(1, len(ys) + 1)
    return (prec * ys).sum() / ys.sum()

def logit(p):
    p = np.clip(p, 1e-6, 1 - 1e-6); return np.log(p / (1 - p))

def calib_fit(p, y):
    """Regresión logística y ~ a + b*logit(p). Devuelve (intercepto, pendiente)."""
    z = logit(p); X = np.column_stack([np.ones_like(z), z]); b = np.array([0., 1.])
    for _ in range(50):
        mu = 1 / (1 + np.exp(-(X @ b))); W = mu * (1 - mu)
        g = X.T @ (y - mu); H = (X * W[:, None]).T @ X + 1e-9 * np.eye(2)
        st = np.linalg.solve(H, g); b = b + st
        if np.abs(st).max() < 1e-8: break
    return b[0], b[1]

def brier(y, p): return float(np.mean((p - y) ** 2))

def ece(y, p, k=10):
    o = np.argsort(p); e = 0.0
    for g in np.array_split(o, k):
        e += len(g) / len(y) * abs(y[g].mean() - p[g].mean())
    return float(e)

def metrics5(y, p):
    a, b = calib_fit(p, y)
    return np.array([auc_fast(y, p), ap_fast(y, p), brier(y, p), b, a])  # AUC, AUC-PR, Brier, pendiente, intercepto

def net_benefit(y, p, t):
    n = len(y); pr = p >= t; tp = (pr & (y == 1)).sum(); fp = (pr & (y == 0)).sum()
    return tp / n - fp / n * t / (1 - t)

def nb_all(y, t):
    pv = y.mean(); return pv - (1 - pv) * t / (1 - t)

def f1_mcc(y, p, thr):
    pr = p >= thr; tp = float((pr & (y == 1)).sum()); fp = float((pr & (y == 0)).sum())
    fn = float((~pr & (y == 1)).sum()); tn = float((~pr & (y == 0)).sum())
    sens = tp / (tp + fn) if tp + fn else 0.; esp = tn / (tn + fp) if tn + fp else 0.
    f1 = 2 * tp / (2 * tp + fp + fn) if tp else 0.
    den = np.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn))
    mcc = (tp * tn - fp * fn) / den if den > 0 else 0.
    return sens, esp, f1, mcc

def best_f1_threshold(y, p):
    grid = np.unique(np.quantile(p, np.linspace(0.05, 0.99, 200)))
    sc = [f1_mcc(y, p, g)[2] for g in grid]; return float(grid[int(np.argmax(sc))])

def holm(pv):
    pv = np.asarray(pv); o = np.argsort(pv); m = len(pv); adj = np.empty(m); run = 0.
    for i, idx in enumerate(o):
        run = max(run, (m - i) * pv[idx]); adj[idx] = min(1., run)
    return adj

def delong(y, P):
    """DeLong rápido (Sun y Xu, 2014). P: (k, n). Devuelve AUC (k,) y covarianza (k,k)."""
    P = np.atleast_2d(P); k = P.shape[0]; pos = P[:, y == 1]; neg = P[:, y == 0]; m = pos.shape[1]; n = neg.shape[1]
    aucs = np.zeros(k); v01 = np.zeros((k, m)); v10 = np.zeros((k, n))
    for r in range(k):
        tz = rankdata(np.concatenate([pos[r], neg[r]])); tx = rankdata(pos[r]); ty = rankdata(neg[r])
        aucs[r] = tz[:m].sum() / m / n - (m + 1) / 2 / n
        v01[r] = (tz[:m] - tx) / n; v10[r] = 1 - (tz[m:] - ty) / m
    S = np.cov(v01).reshape(k, k) / m + np.cov(v10).reshape(k, k) / n
    return aucs, S

def delong_pairs(y, preds):
    ids = list(preds); P = np.vstack([preds[i] for i in ids]); aucs, S = delong(y, P); out = []
    for i in range(len(ids)):
        for j in range(i + 1, len(ids)):
            d = aucs[i] - aucs[j]; v = S[i, i] + S[j, j] - 2 * S[i, j]
            z = d / np.sqrt(v) if v > 0 else 0.; out.append((ids[i], ids[j], d, 2 * norm.sf(abs(z))))
    adj = holm([o[3] for o in out])
    return [(a, b, d, p, q) for (a, b, d, p), q in zip(out, adj)], dict(zip(ids, aucs)), S

def pct_ci(arr, d=2):
    return np.percentile(arr, 2.5, axis=0), np.percentile(arr, 97.5, axis=0)


# ----------------------------------------------------------------------------- preprocesamiento
def prep(Xtr, Xte, strategy="median", seed=0):
    if strategy == "median":
        imp = SimpleImputer(strategy="median")
    else:  # MICE: imputación por ecuaciones encadenadas con muestreo posterior (una imputación por semilla)
        imp = IterativeImputer(sample_posterior=True, max_iter=10, random_state=seed, initial_strategy="median")
    a = imp.fit_transform(Xtr); b = imp.transform(Xte)
    sc = StandardScaler().fit(a); return sc.transform(a), sc.transform(b)


# ----------------------------------------------------------------------------- modelos
def cox_fit(X, y, pen, cols):
    df = pd.DataFrame(X, columns=cols); df["T"] = HORIZONTE; df["E"] = y.astype(int)
    m = CoxPHFitter(penalizer=pen); m.fit(df, "T", "E"); return m

def cox_prob(m, X, cols):
    sf = m.predict_survival_function(pd.DataFrame(X, columns=cols), times=[HORIZONTE])
    return 1 - sf.values[0]

def cox_oof(X, y, seed, k=3):
    oof = np.zeros(len(y))
    for a, b in StratifiedKFold(k, shuffle=True, random_state=seed).split(X, y):
        m = cox_fit(X[a], y[a], 0.08, FEATS)
        oof[b] = m.predict_log_partial_hazard(pd.DataFrame(X[b], columns=FEATS)).values
    return oof

def space(name, trial):
    if name == "rf":
        return dict(n_estimators=trial.suggest_int("n_estimators", 100, 500, step=50),
                    max_depth=trial.suggest_int("max_depth", 3, 12),
                    min_samples_leaf=trial.suggest_int("min_samples_leaf", 5, 60, log=True),
                    max_features=trial.suggest_categorical("max_features", ["sqrt", "log2", 0.5]))
    return dict(n_estimators=trial.suggest_int("n_estimators", 50, 400, step=25),
                max_depth=trial.suggest_int("max_depth", 2, 6),
                learning_rate=trial.suggest_float("learning_rate", 0.01, 0.2, log=True),
                subsample=trial.suggest_float("subsample", 0.6, 1.0),
                colsample_bytree=trial.suggest_float("colsample_bytree", 0.5, 1.0),
                min_child_weight=trial.suggest_int("min_child_weight", 1, 20),
                reg_lambda=trial.suggest_float("reg_lambda", 1e-2, 30.0, log=True))

def build_tree(name, params, seed):
    if name == "rf":
        return RandomForestClassifier(**params, random_state=seed, n_jobs=1)
    if name == "xgb":
        return XGBClassifier(**params, random_state=seed, n_jobs=1, tree_method="hist", eval_metric="logloss", verbosity=0)
    return XGBRegressor(**params, random_state=seed, n_jobs=1, tree_method="hist", verbosity=0)  # xgbcox

def tune(name, Xtr, ytr, n_trials, seed):
    """Optuna (TPE, semilla fija, poda por mediana) dentro del conjunto de entrenamiento recibido.
    RF/XGBoost: AUC medio en CV estratificada de 3 particiones.
    XGBoost-Cox: correlación con el log-riesgo parcial de Cox fuera de muestra."""
    optuna.logging.set_verbosity(optuna.logging.WARNING)
    folds = list(StratifiedKFold(3, shuffle=True, random_state=seed).split(Xtr, ytr))
    oof = cox_oof(Xtr, ytr, seed) if name == "xgbcox" else None

    def obj(trial):
        params = space("rf" if name == "rf" else "xgb", trial); sc = []
        for i, (a, b) in enumerate(folds):
            mdl = build_tree(name, params, seed)
            if name == "xgbcox":
                mdl.fit(Xtr[a], oof[a]); s = np.corrcoef(mdl.predict(Xtr[b]), oof[b])[0, 1]
            else:
                mdl.fit(Xtr[a], ytr[a]); s = auc_fast(ytr[b], mdl.predict_proba(Xtr[b])[:, 1])
            sc.append(s); trial.report(float(np.mean(sc)), i)
            if trial.should_prune(): raise optuna.TrialPruned()
        return float(np.mean(sc))

    st = optuna.create_study(direction="maximize", sampler=optuna.samplers.TPESampler(seed=seed),
                             pruner=optuna.pruners.MedianPruner(n_startup_trials=5, n_warmup_steps=0))
    st.optimize(obj, n_trials=n_trials)
    npr = sum(t.state == optuna.trial.TrialState.PRUNED for t in st.trials)
    return st.best_params, npr / n_trials

class LSTMAtt(nn.Module):
    def __init__(s, F, H=24, drop=0.15):
        super().__init__(); s.lstm = nn.LSTM(F, H, batch_first=True); s.att = nn.Linear(H, 1)
        s.drop = nn.Dropout(drop); s.out = nn.Linear(H, 1)
    def forward(s, x, mask):
        h, _ = s.lstm(x); a = s.att(h).squeeze(-1).masked_fill(~mask, -1e9); w = torch.softmax(a, 1)
        return s.out(s.drop((w.unsqueeze(-1) * h).sum(1))).squeeze(-1)

def to_seq(X, visits=4):
    """Una sola medición basal: la visita 1 contiene los predictores; las visitas 2-4 se enmascaran."""
    x = np.zeros((len(X), visits, X.shape[1]), dtype=np.float32); x[:, 0, :] = X
    mask = np.zeros((len(X), visits), dtype=bool); mask[:, 0] = True
    return torch.tensor(x), torch.tensor(mask)

def cox_loss(lp, e):
    """Verosimilitud parcial con seguimiento común (todos los individuos en riesgo en el tiempo del evento)."""
    ne = e.sum()
    return -(lp[e == 1].sum() - ne * torch.logsumexp(lp, 0)) / ne.clamp(min=1)

def fit_lstm(Xtr, ytr, seed, epochs=90, patience=12):
    torch.manual_seed(seed); torch.set_num_threads(1); np.random.seed(seed)
    a, b = train_test_split(np.arange(len(ytr)), test_size=0.15, stratify=ytr, random_state=seed)
    xa, ma = to_seq(Xtr[a]); xb, mb = to_seq(Xtr[b]); ea = torch.tensor(ytr[a], dtype=torch.float32); eb = torch.tensor(ytr[b], dtype=torch.float32)
    net = LSTMAtt(Xtr.shape[1]); opt = torch.optim.Adam(net.parameters(), lr=0.01)
    best, bad, state = 1e9, 0, None
    for ep in range(epochs):
        net.train(); opt.zero_grad(); loss = cox_loss(net(xa, ma), ea); loss.backward(); opt.step()
        net.eval()
        with torch.no_grad(): vl = cox_loss(net(xb, mb), eb).item()
        if vl < best - 1e-6: best, bad, state = vl, 0, {k: v.clone() for k, v in net.state_dict().items()}
        else:
            bad += 1
            if bad >= patience: break
    net.load_state_dict(state); net.eval(); return net

def lstm_score(net, X):
    x, m = to_seq(X)
    with torch.no_grad(): return net(x, m).numpy()

def fit_model(name, Xtr, ytr, params=None, seed=0):
    """Ajusta el modelo y devuelve una función X -> probabilidad de ECC a 10 años."""
    if name == "cox":
        m = cox_fit(Xtr, ytr, 0.08, FEATS); return lambda X: cox_prob(m, X, FEATS)
    if name == "lr":  # L2 (predeterminado), C=1
        m = LogisticRegression(C=1.0, max_iter=2000).fit(Xtr, ytr); return lambda X: m.predict_proba(X)[:, 1]
    if name in ("rf", "xgb"):
        m = build_tree(name, params, seed).fit(Xtr, ytr); return lambda X: m.predict_proba(X)[:, 1]
    if name == "xgbcox":
        oof = cox_oof(Xtr, ytr, seed); reg = build_tree("xgbcox", params, seed).fit(Xtr, oof)
        cal = cox_fit(reg.predict(Xtr)[:, None], ytr, 0.01, ["score"])
        return lambda X: cox_prob(cal, reg.predict(X)[:, None], ["score"])
    if name == "lstm":
        net = fit_lstm(Xtr, ytr, seed); cal = cox_fit(lstm_score(net, Xtr)[:, None], ytr, 0.01, ["score"])
        return lambda X: cox_prob(cal, lstm_score(net, X)[:, None], ["score"])
    raise ValueError(name)

def tune_all(Xtr, ytr, n_trials, seed):
    P, PR = {}, {}
    for nm in ("rf", "xgb", "xgbcox"):
        P[nm], PR[nm] = tune(nm, Xtr, ytr, n_trials, seed)
    return P, PR


# ----------------------------------------------------------------------------- A. CV repetida
def run_fold(k, tr, te, X, y, n_trials):
    Xtr, Xte = prep(X[tr], X[te]); seed = SEED + k
    params, pr = tune_all(Xtr, y[tr], n_trials, seed)
    preds = {nm: fit_model(nm, Xtr, y[tr], params.get(nm), seed)(Xte) for nm in MODELS}
    return k, te, preds, params, pr

def stage_cv(X, y, args):
    rskf = RepeatedStratifiedKFold(n_splits=args.folds, n_repeats=args.reps, random_state=SEED)
    splits = list(rskf.split(X, y))
    res = Parallel(n_jobs=args.jobs, verbose=5)(delayed(run_fold)(k, tr, te, X, y, args.n_ensayos) for k, (tr, te) in enumerate(splits))
    n = len(y); oof = {m: np.zeros((args.reps, n)) for m in MODELS}
    fold_auc = {m: [] for m in MODELS}; rows = []; prun = []
    for k, te, preds, params, pr in sorted(res, key=lambda r: r[0]):
        rep = k // args.folds
        for m in MODELS:
            oof[m][rep, te] = preds[m]; fold_auc[m].append(auc_fast(y[te], preds[m]))
        for nm in params: rows.append(dict(particion=k, modelo=nm, **params[nm]))
        prun.append(np.mean(list(pr.values())))
    pd.DataFrame(rows).to_csv(os.path.join(args.out, "hiperparametros_cv.csv"), index=False)
    return oof, fold_auc, float(np.mean(prun)), splits

def boot_cv_model(Pm, y, idxs):
    """Pm: (reps, n). Para cada réplica: promedio sobre repeticiones de las 5 métricas."""
    out = np.zeros((len(idxs), 5))
    for b, idx in enumerate(idxs):
        yb = y[idx]; out[b] = np.mean([metrics5(yb, Pm[r][idx]) for r in range(Pm.shape[0])], axis=0)
    return out

def report_cv(oof, fold_auc, y, splits, args, rng):
    n = len(y); idxs = [rng.integers(0, n, n) for _ in range(args.n_boot)]
    boots = Parallel(n_jobs=args.jobs)(delayed(boot_cv_model)(oof[m], y, idxs) for m in MODELS)
    rows = []
    for m, B in zip(MODELS, boots):
        pt = np.mean([metrics5(y, oof[m][r]) for r in range(oof[m].shape[0])], axis=0); lo, hi = pct_ci(B)
        names = ["auc", "aucpr", "brier", "slope", "int"]; dd = [2, 2, 3, 2, 2]
        for i, nm in enumerate(names):
            put(f"cv_{m}_{nm}", fci(pt[i], lo[i], hi[i], dd[i])); put(f"cv_{m}_{nm}_p", f(pt[i], dd[i]))
        put(f"cv_{m}_auc_ic", f"{f(lo[0])}-{f(hi[0])}")
        fa = np.array(fold_auc[m]); put(f"cv_{m}_auc_sd", f(fa.std(ddof=1), 3))
        rows.append(dict(modelo=NOMBRE[m], AUC=pt[0], AUC_lo=lo[0], AUC_hi=hi[0], AUCPR=pt[1], AUCPR_lo=lo[1], AUCPR_hi=hi[1],
                         Brier=pt[2], Brier_lo=lo[2], Brier_hi=hi[2], pendiente=pt[3], pend_lo=lo[3], pend_hi=hi[3], intercepto=pt[4]))
        R[f"cv_{m}"] = dict(pt=pt.tolist(), lo=lo.tolist(), hi=hi.tolist())
    pd.DataFrame(rows).to_csv(os.path.join(args.out, "tabla_cv_repetida.csv"), index=False)
    # Prueba t corregida de Nadeau-Bengio sobre el AUC por partición (J = k*r evaluaciones)
    J = len(fold_auc["cox"]); ratio = 1.0 / (args.folds - 1)  # n_prueba / n_entrenamiento
    pairs = []
    for i in range(len(MODELS)):
        for j in range(i + 1, len(MODELS)):
            d = np.array(fold_auc[MODELS[i]]) - np.array(fold_auc[MODELS[j]]); v = d.var(ddof=1)
            tt = d.mean() / np.sqrt((1 / J + ratio) * v) if v > 0 else 0.; pairs.append((MODELS[i], MODELS[j], d.mean(), 2 * tdist.sf(abs(tt), J - 1)))
    adj = holm([p[3] for p in pairs]); pr_rows = []; sig = []
    for (a, b, d, p), q in zip(pairs, adj):
        pr_rows.append(dict(A=NOMBRE[a], B=NOMBRE[b], dif_AUC=d, p_NB=p, p_Holm=q))
        if q < 0.05: sig.append(f"{NOMBRE[a]} frente a {NOMBRE[b]} (diferencia de AUC {f(d, 3)}; p ajustado {fp(q)})")
    pd.DataFrame(pr_rows).to_csv(os.path.join(args.out, "tabla_cv_comparaciones_pareadas.csv"), index=False)
    put("cv_nb_nsig", str(len(sig)))
    put("cv_nb_text", ("Tras el ajuste de Holm, las diferencias pareadas significativas fueron: " + "; ".join(sig) + "."
                       ) if sig else "Tras el ajuste de Holm, ninguna de las 15 comparaciones pareadas fue significativa.")
    put("cv_nb_min_p", fp(min(adj)))
    # Subgrupos con las predicciones fuera de muestra (promedio de repeticiones)
    return pairs

def fp(p): return "<0,001" if p < 0.001 else f(p, 3)

def report_subgroups(oof, y, Xraw):
    sex = Xraw[:, FEATS.index("male")]; age = Xraw[:, FEATS.index("age")]
    G = {"mujer": sex == 0, "hombre": sex == 1, "lt60": age < 60, "ge60": age >= 60}
    for g, msk in G.items():
        put(f"sg_n_{g}", str(int(msk.sum()))); put(f"sg_ev_{g}", str(int(y[msk].sum())))
        for m in MODELS:
            put(f"sg_{m}_{g}", f(np.mean([auc_fast(y[msk], oof[m][r][msk]) for r in range(oof[m].shape[0])])))


# ----------------------------------------------------------------------------- C. partición 80/20
def boot_holdout(preds, y, args, rng):
    n = len(y); idxs = [rng.integers(0, n, n) for _ in range(args.n_boot)]
    B = {m: np.array([metrics5(y[i], preds[m][i]) for i in idxs]) for m in MODELS}
    D = {}
    for i in range(len(MODELS)):
        for j in range(i + 1, len(MODELS)):
            a, b = MODELS[i], MODELS[j]; D[(a, b)] = B[a][:, 0] - B[b][:, 0]
    return B, D

def perm_importance(pred_fn, Xte, yte, rng, nrep=10):
    base = auc_fast(yte, pred_fn(Xte)); imp = []
    for j in range(Xte.shape[1]):
        d = []
        for _ in range(nrep):
            Xp = Xte.copy(); Xp[:, j] = rng.permutation(Xp[:, j]); d.append(base - auc_fast(yte, pred_fn(Xp)))
        imp.append(np.mean(d))
    return np.array(imp)

def one_mice(i, Xtr_raw, ytr, Xte_raw, yte, params):
    Xa, Xb = prep(Xtr_raw, Xte_raw, "mice", seed=SEED + 100 + i); out = {}
    for m in MODELS:
        p = fit_model(m, Xa, ytr, params.get(m), SEED + i)(Xb); a, S = delong(yte, p); out[m] = (float(a[0]), float(S[0, 0]))
    return out

def rubin(est, var):
    est, var = np.array(est), np.array(var); mm = len(est); q = est.mean(); u = var.mean(); b = est.var(ddof=1) if mm > 1 else 0.
    tot = u + (1 + 1 / mm) * b; df = (mm - 1) * (1 + u / ((1 + 1 / mm) * b)) ** 2 if b > 0 else 1e6
    h = tdist.ppf(0.975, df) * np.sqrt(tot); return q, q - h, q + h

def stage_holdout(X, y, args, rng):
    tr, te = train_test_split(np.arange(len(y)), test_size=0.2, stratify=y, random_state=SEED)
    Xtr_raw, Xte_raw, ytr, yte = X[tr], X[te], y[tr], y[te]; Xtr, Xte = prep(Xtr_raw, Xte_raw)
    put("ho_ntr", str(len(tr))); put("ho_evtr", str(int(ytr.sum()))); put("ho_nte", str(len(te))); put("ho_evte", str(int(yte.sum())))
    params, prun = tune_all(Xtr, ytr, args.n_ensayos, SEED); R["ho_params"] = params; put("ho_pruned_pct", f(100 * np.mean(list(prun.values())), 0))
    fns = {m: fit_model(m, Xtr, ytr, params.get(m), SEED) for m in MODELS}
    pte = {m: fns[m](Xte) for m in MODELS}
    # predicciones fuera de muestra del ENTRENAMIENTO (5 particiones): umbral F1 y recalibración
    oof = {m: np.zeros(len(ytr)) for m in MODELS}
    for a, b in StratifiedKFold(5, shuffle=True, random_state=SEED).split(Xtr, ytr):
        for m in MODELS: oof[m][b] = fit_model(m, Xtr[a], ytr[a], params.get(m), SEED)(Xtr[b])
    # IC bootstrap (n_boot réplicas) para los 6 modelos y diferencias pareadas
    B, D = boot_holdout(pte, yte, args, rng); names = ["auc", "aucpr", "brier", "slope", "int"]; dd = [2, 2, 3, 2, 2]; rows = []
    for m in MODELS:
        pt = metrics5(yte, pte[m]); lo, hi = pct_ci(B[m])
        for i, nm in enumerate(names[:4]): put(f"ho_{m}_{nm}", fci(pt[i], lo[i], hi[i], dd[i]))
        put(f"ho_{m}_auc_p", f(pt[0])); put(f"ho_{m}_slope_p", f(pt[3])); put(f"ho_{m}_int_p", f(pt[4]))
        rows.append(dict(modelo=NOMBRE[m], AUC=pt[0], AUC_lo=lo[0], AUC_hi=hi[0], AUCPR=pt[1], Brier=pt[2], pendiente=pt[3], intercepto=pt[4]))
    pd.DataFrame(rows).to_csv(os.path.join(args.out, "tabla_holdout.csv"), index=False)
    # DeLong + Holm (15 comparaciones) + IC de la diferencia por bootstrap pareado
    dl, aucs, S = delong_pairs(yte, pte); sig = []; rows = []
    for a, b, d, p, q in dl:
        lo, hi = pct_ci(D[(a, b)]); rows.append(dict(A=NOMBRE[a], B=NOMBRE[b], dif_AUC=d, lo=lo, hi=hi, p_DeLong=p, p_Holm=q))
        if q < 0.05: sig.append(f"{NOMBRE[a]} frente a {NOMBRE[b]} (diferencia {f(d, 3)}; IC 95% {f(lo, 3)} a {f(hi, 3)}; p ajustado {fp(q)})")
        put(f"dl_{a}_{b}", f"{f(d, 3)} (IC 95%: {f(lo, 3)} a {f(hi, 3)}; p ajustado {fp(q)})")
    pd.DataFrame(rows).to_csv(os.path.join(args.out, "tabla_holdout_delong.csv"), index=False)
    put("dl_nsig", str(len(sig)))
    put("dl_text", ("Tras el ajuste de Holm, las comparaciones significativas fueron: " + "; ".join(sig) + "." if sig
                    else "Tras el ajuste de Holm, ninguna de las 15 comparaciones pareadas de DeLong fue significativa."))
    # Umbral F1 (elegido en el entrenamiento) frente a beneficio neto: auditoría de la métrica de umbral
    tab = []; grid = np.linspace(0.10, 0.30, 41)
    for m in MODELS:
        thr = best_f1_threshold(ytr, oof[m]); se, es, f1, mcc = f1_mcc(yte, pte[m], thr)
        nbm = float(np.mean([net_benefit(yte, pte[m], t) for t in grid]))
        tab.append(dict(m=m, thr=thr, sens=se, esp=es, f1=f1, mcc=mcc, nb_f1=net_benefit(yte, pte[m], thr),
                        nb10=net_benefit(yte, pte[m], .10), nb20=net_benefit(yte, pte[m], .20), nbm=nbm))
    rf1 = rankdata([-t["f1"] for t in tab]); rnb = rankdata([-t["nbm"] for t in tab])
    for t, a, b in zip(tab, rf1, rnb):
        m = t["m"]; put(f"th_{m}_umbral", f(t["thr"])); put(f"th_{m}_sens", f(100 * t["sens"], 1)); put(f"th_{m}_esp", f(100 * t["esp"], 1))
        put(f"th_{m}_f1", f(t["f1"])); put(f"th_{m}_mcc", f(t["mcc"])); put(f"th_{m}_nbf1", f(100 * t["nb_f1"], 1))
        put(f"th_{m}_nbm", f(100 * t["nbm"], 1)); put(f"th_{m}_rf1", f(a, 0)); put(f"th_{m}_rnb", f(b, 0))
    rho = spearmanr(rf1, rnb)[0]; put("th_rho", f(rho)); put("th_nball", f(100 * float(np.mean([nb_all(yte, t) for t in grid])), 1))
    put("th_best_f1", NOMBRE[tab[int(np.argmax([t["f1"] for t in tab]))]["m"]]); put("th_best_nb", NOMBRE[tab[int(np.argmax([t["nbm"] for t in tab]))]["m"]])
    pd.DataFrame(tab).to_csv(os.path.join(args.out, "tabla_umbral_f1_vs_beneficio_neto.csv"), index=False)
    # Recalibración logística: intercepto y pendiente aprendidos en predicciones fuera de muestra del entrenamiento
    prec = {}; rows = []
    for m in MODELS:
        a0, b0 = calib_fit(oof[m], ytr); prec[m] = 1 / (1 + np.exp(-(a0 + b0 * logit(pte[m]))))
        for tag, p in (("pre", pte[m]), ("post", prec[m])):
            ai, sl = calib_fit(p, yte)
            put(f"rc_{m}_slope_{tag}", f(sl)); put(f"rc_{m}_int_{tag}", f(ai)); put(f"rc_{m}_brier_{tag}", f(brier(yte, p), 3)); put(f"rc_{m}_ece_{tag}", f(ece(yte, p), 3))
            for t in THR: put(f"rc_{m}_nb{int(t * 100)}_{tag}", f(100 * net_benefit(yte, p, t), 1))
            rows.append(dict(modelo=NOMBRE[m], fase=tag, pendiente=sl, intercepto=ai, brier=brier(yte, p), ece=ece(yte, p),
                             **{f"nb_{int(t * 100)}": net_benefit(yte, p, t) for t in THR}))
        put(f"rc_{m}_cal_a", f(a0)); put(f"rc_{m}_cal_b", f(b0))
    for t in THR: put(f"rc_all_nb{int(t * 100)}", f(100 * nb_all(yte, t), 1))
    pd.DataFrame(rows).to_csv(os.path.join(args.out, "tabla_recalibracion.csv"), index=False)
    for m in ("xgb", "rf"):
        g = [net_benefit(yte, prec[m], t) - net_benefit(yte, pte[m], t) for t in THR]
        put(f"rc_{m}_gain_nb", f(100 * float(np.mean(g)), 2))
    # Importancia por permutación (caída media del AUC) en el conjunto de prueba
    for m in MODELS:
        imp = perm_importance(fns[m], Xte, yte, rng, 5 if m in ("cox", "xgbcox", "lstm") else 10)
        top = np.argsort(-imp)[:5]; put(f"imp_{m}", ", ".join(ES[FEATS[j]] for j in top))
    # Sensibilidad a la imputación en los 6 modelos
    sens = stage_sensitivity(Xtr_raw, ytr, Xte_raw, yte, params, pte, args)
    return dict(pte=pte, prec=prec, yte=yte, ytr=ytr, oof=oof, params=params, X=(Xtr_raw, Xte_raw))

def stage_sensitivity(Xtr_raw, ytr, Xte_raw, yte, params, pte, args):
    mice = Parallel(n_jobs=args.jobs)(delayed(one_mice)(i, Xtr_raw, ytr, Xte_raw, yte, params) for i in range(args.m_imp))
    mtr = ~np.isnan(Xtr_raw).any(1); mte = ~np.isnan(Xte_raw).any(1)
    Xa, Xb = prep(Xtr_raw[mtr], Xte_raw[mte]); put("se_cc_ntr", str(int(mtr.sum()))); put("se_cc_evtr", str(int(ytr[mtr].sum())))
    put("se_cc_nte", str(int(mte.sum()))); put("se_cc_evte", str(int(yte[mte].sum()))); put("se_m", str(args.m_imp)); rows = []; allmax = 0.
    for m in MODELS:
        a_med = auc_fast(yte, pte[m]); _, S = delong(yte, pte[m]); lo_m, hi_m = a_med - 1.96 * np.sqrt(S[0, 0]), a_med + 1.96 * np.sqrt(S[0, 0])
        q, lo, hi = rubin([r[m][0] for r in mice], [r[m][1] for r in mice])
        p_cc = fit_model(m, Xa, ytr[mtr], params.get(m), SEED)(Xb); a_cc = auc_fast(yte[mte], p_cc)
        mx = max(abs(q - a_med), abs(a_cc - a_med)); allmax = max(allmax, mx)
        put(f"se_{m}_med", fci(a_med, lo_m, hi_m)); put(f"se_{m}_mice", fci(q, lo, hi)); put(f"se_{m}_cc", f(a_cc)); put(f"se_{m}_maxd", f(mx, 3))
        rows.append(dict(modelo=NOMBRE[m], AUC_mediana=a_med, AUC_MICE_Rubin=q, MICE_lo=lo, MICE_hi=hi, AUC_casos_completos=a_cc, max_abs_dif=mx))
    put("se_maxall", f(allmax, 3)); pd.DataFrame(rows).to_csv(os.path.join(args.out, "tabla_sensibilidad_imputacion.csv"), index=False)
    return rows


# ----------------------------------------------------------------------------- B. bootstrap con optimismo
def one_opt_boot(b, X, y, params, seed):
    rg = np.random.default_rng(seed + b); idx = rg.integers(0, len(y), len(y)); Xb, Xo = prep(X[idx], X)
    out = {}
    for m in MODELS:
        fn = fit_model(m, Xb, y[idx], params.get(m), seed + b); pa, po = fn(Xb), fn(Xo)
        out[m] = (metrics5(y[idx], pa), metrics5(y, po))
    return out

def stage_opt(X, y, args):
    Xp, _ = prep(X, X); params, _ = tune_all(Xp, y, args.n_ensayos, SEED)
    app = {m: fit_model(m, Xp, y, params.get(m), SEED)(Xp) for m in MODELS}
    res = Parallel(n_jobs=args.jobs, verbose=2)(delayed(one_opt_boot)(b, X, y, params, SEED) for b in range(args.n_opt_boot)); rows = []
    for m in MODELS:
        a = metrics5(y, app[m]); opt = np.mean([r[m][0] - r[m][1] for r in res], axis=0); slope_orig = np.mean([r[m][1][3] for r in res])
        put(f"op_{m}_app", f(a[0])); put(f"op_{m}_opt", f(opt[0], 3)); put(f"op_{m}_cor", f(a[0] - opt[0]))
        put(f"op_{m}_brier", f(a[2] - opt[2], 3)); put(f"op_{m}_slope", f(slope_orig))
        rows.append(dict(modelo=NOMBRE[m], AUC_aparente=a[0], optimismo=opt[0], AUC_corregido=a[0] - opt[0], Brier_corregido=a[2] - opt[2], pendiente_bootstrap=slope_orig))
    put("op_nboot", str(args.n_opt_boot)); pd.DataFrame(rows).to_csv(os.path.join(args.out, "tabla_bootstrap_optimismo.csv"), index=False)


# ----------------------------------------------------------------------------- figuras
def figures(oof, y, ho, args):
    import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
    col = dict(zip(MODELS, ["#1b6ca8", "#555555", "#2a9d8f", "#e76f51", "#8e5ea2", "#b5a000"]))
    grid = np.linspace(0, 1, 201)
    def roc(yv, p):
        o = np.argsort(-p, kind="mergesort"); ys = yv[o]; tpr = np.r_[0, np.cumsum(ys) / ys.sum()]; fpr = np.r_[0, np.cumsum(1 - ys) / (1 - ys).sum()]
        return np.interp(grid, fpr, tpr)
    fig, ax = plt.subplots(1, 2, figsize=(10, 4.8))
    for m in MODELS:
        ax[0].plot(grid, np.mean([roc(y, oof[m][r]) for r in range(oof[m].shape[0])], axis=0), color=col[m], label=NOMBRE[m])
        ax[1].plot(grid, roc(ho["yte"], ho["pte"][m]), color=col[m], label=NOMBRE[m])
    for a, t in zip(ax, ["A. Validación cruzada repetida 5 × 10 (promedio)", "B. Partición 80/20 (prueba)"]):
        a.plot([0, 1], [0, 1], "k--", lw=.8); a.set_xlabel("1 − especificidad"); a.set_ylabel("Sensibilidad"); a.set_title(t, fontsize=10); a.set_aspect("equal")
    ax[0].legend(fontsize=8, loc="lower right"); plt.tight_layout(); plt.savefig(os.path.join(args.out, "fig2_roc.png"), dpi=300); plt.close()
    fig, ax = plt.subplots(2, 3, figsize=(11, 7), sharex=True, sharey=True)
    def dec(yv, p, k=10):
        o = np.argsort(p); g = np.array_split(o, k); return np.array([p[i].mean() for i in g]), np.array([yv[i].mean() for i in g])
    for a, m in zip(ax.ravel(), MODELS):
        a.plot([0, .6], [0, .6], "k--", lw=.8)
        xs, ys = zip(*[dec(y, oof[m][r]) for r in range(oof[m].shape[0])]); a.plot(np.mean(xs, 0), np.mean(ys, 0), "-o", ms=3, color=col[m], label="CV repetida")
        x1, y1 = dec(ho["yte"], ho["pte"][m]); x2, y2 = dec(ho["yte"], ho["prec"][m])
        a.plot(x1, y1, "s", ms=4, mfc="none", color="k", label="80/20 original"); a.plot(x2, y2, "^", ms=4, color="#d62728", label="80/20 recalibrado")
        a.set_title(NOMBRE[m], fontsize=10); a.set_xlim(0, .6); a.set_ylim(0, .6)
    ax[0, 0].legend(fontsize=7); fig.supxlabel("Riesgo predicho (promedio por decil)"); fig.supylabel("Frecuencia observada")
    plt.tight_layout(); plt.savefig(os.path.join(args.out, "fig3_calibracion.png"), dpi=300); plt.close()
    ts = np.linspace(0.10, 0.30, 41); fig, ax = plt.subplots(1, 2, figsize=(10, 4.5), sharey=True)
    for a, key, t in zip(ax, ["pte", "prec"], ["A. Probabilidades originales", "B. Tras recalibración logística"]):
        for m in MODELS: a.plot(ts, [net_benefit(ho["yte"], ho[key][m], u) for u in ts], color=col[m], label=NOMBRE[m])
        a.plot(ts, [nb_all(ho["yte"], u) for u in ts], "k:", label="Tratar a todos"); a.axhline(0, color="gray", lw=.8, label="No tratar a nadie")
        a.set_xlabel("Umbral de riesgo"); a.set_title(t, fontsize=10); a.set_ylim(-0.02, None)
    ax[0].set_ylabel("Beneficio neto"); ax[0].legend(fontsize=7); plt.tight_layout(); plt.savefig(os.path.join(args.out, "fig4_curvas_decision.png"), dpi=300); plt.close()


# ----------------------------------------------------------------------------- D. Riley et al. (2020)
def riley_binary(p, prev, r2cs, S=0.9, delta=0.05, margin=0.05):
    lnl0 = prev * np.log(prev) + (1 - prev) * np.log(1 - prev); maxr2 = 1 - np.exp(2 * lnl0)
    n1 = p / ((S - 1) * np.log(1 - r2cs / S)); svh = r2cs / (r2cs + delta * maxr2); n2 = p / ((svh - 1) * np.log(1 - r2cs / svh))
    n3 = (1.96 / margin) ** 2 * prev * (1 - prev); n = max(n1, n2, n3)
    return dict(max_r2cs=maxr2, r2cs=r2cs, n_shrink=n1, n_optim=n2, n_prev=n3, n_min=n, eventos_min=n * prev, epp_min=n * prev / p)

def stage_riley(X, y, args):
    p, prev = len(FEATS), float(y.mean()); base = riley_binary(p, prev, 0.15 * riley_binary(p, prev, 0.1)["max_r2cs"]); rows = []
    for nm, r2 in [("0,05", 0.05), ("0,10", 0.10), ("15% del máximo", base["r2cs"]), ("0,20", 0.20)]:
        r = riley_binary(p, prev, r2); r["escenario"] = nm; rows.append(r)
    pd.DataFrame(rows).to_csv(os.path.join(args.out, "tabla_riley.csv"), index=False); R["riley"] = rows
    # R2 de Cox-Snell observado (aparente) de la regresión logística con los 14 predictores
    Xp, _ = prep(X, X); lr = LogisticRegression(C=1e6, max_iter=5000).fit(Xp, y); pp = lr.predict_proba(Xp)[:, 1]
    ll1 = np.sum(y * np.log(pp) + (1 - y) * np.log(1 - pp)); ll0 = len(y) * (prev * np.log(prev) + (1 - prev) * np.log(1 - prev))
    r2obs = 1 - np.exp(2 * (ll0 - ll1) / len(y)); put("ri_r2obs", f(r2obs, 3)); put("ri_r2obs_nmin", f(riley_binary(p, prev, r2obs)["n_min"], 0))
    for k, v in base.items(): put(f"ri_{k}", f(v, 3 if k in ("max_r2cs", "r2cs") else (1 if k == "epp_min" else 0)))


# ----------------------------------------------------------------------------- principal
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", required=True); ap.add_argument("--out", default="salida_cardioai")
    ap.add_argument("--modo", choices=["completo", "rapido"], default="completo"); ap.add_argument("--jobs", type=int, default=-1)
    ap.add_argument("--n-ensayos", type=int, default=40, help="ensayos Optuna por modelo y partición (30-50)")
    ap.add_argument("--folds", type=int, default=5); ap.add_argument("--reps", type=int, default=10)
    ap.add_argument("--n-boot", type=int, default=2000); ap.add_argument("--n-opt-boot", type=int, default=500); ap.add_argument("--m-imp", type=int, default=10)
    a = ap.parse_args()
    if a.modo == "rapido": a.n_ensayos, a.folds, a.reps, a.n_boot, a.n_opt_boot, a.m_imp = 6, 3, 2, 100, 6, 2
    os.makedirs(a.out, exist_ok=True); t0 = time.time(); rng = np.random.default_rng(SEED)
    df = pd.read_csv(a.csv); X = df[FEATS].to_numpy(float); y = df["TenYearCHD"].to_numpy(int)
    log = [f"Python {platform.python_version()}; numpy {np.__version__}; pandas {pd.__version__}; torch {torch.__version__}; optuna {optuna.__version__}",
           f"Modo: {a.modo}; semilla {SEED}; ensayos {a.n_ensayos}; CV {a.folds}x{a.reps}; bootstrap {a.n_boot}; bootstrap optimismo {a.n_opt_boot}; MICE m={a.m_imp}",
           f"Registros: {len(y)}; eventos: {int(y.sum())} ({100 * y.mean():.2f}%); predictores: {len(FEATS)}"]
    put("versiones", "Python %s, NumPy %s, pandas %s, SciPy %s, scikit-learn %s, XGBoost %s, lifelines %s, Optuna %s y PyTorch %s" % (platform.python_version(), np.__version__, pd.__version__, __import__("scipy").__version__, __import__("sklearn").__version__, __import__("xgboost").__version__, __import__("lifelines").__version__, optuna.__version__, torch.__version__.split("+")[0]))
    stage_riley(X, y, a)
    oof, fold_auc, prun, splits = stage_cv(X, y, a); put("cv_pruned_pct", f(100 * prun, 0)); put("cv_nfolds", str(a.folds * a.reps))
    report_cv(oof, fold_auc, y, splits, a, rng); report_subgroups(oof, y, X)
    ho = stage_holdout(X, y, a, rng); stage_opt(X, y, a); figures(oof, y, ho, a)
    json.dump(M, open(os.path.join(a.out, "marcadores.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(R, open(os.path.join(a.out, "resultados_numericos.json"), "w"), default=lambda o: o.tolist() if hasattr(o, "tolist") else str(o), indent=1)
    log.append(f"Tiempo total: {(time.time() - t0) / 60:.1f} min"); open(os.path.join(a.out, "registro_ejecucion.txt"), "w").write("\n".join(log))
    print("\n".join(log)); print(f"{len(M)} marcadores escritos en {a.out}/marcadores.json")

if __name__ == "__main__":
    main()
