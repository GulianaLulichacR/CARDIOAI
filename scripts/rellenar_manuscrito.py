#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Sustituye los marcadores [ACTUALIZAR CON SALIDA DEL SCRIPT: clave] del manuscrito por los valores de marcadores.json
e inserta las figuras generadas. Los marcadores con sufijo _en (resumen en inglés) se convierten a punto decimal.
Uso: python rellenar_manuscrito.py manuscrito_Q1_reescrito.docx salida_cardioai manuscrito_Q1_final.docx"""
import json, re, sys, os
from docx import Document
from docx.shared import Cm
from docx.enum.text import WD_COLOR_INDEX

src, carpeta, dst = sys.argv[1:4]
M = json.load(open(os.path.join(carpeta, "marcadores.json"), encoding="utf-8"))
doc = Document(src)
RX = re.compile(r"^\[ACTUALIZAR CON SALIDA DEL SCRIPT: ([^\]]+)\]$"); FG = re.compile(r"^\[INSERTAR FIGURA: ([^\]]+)\]$")
faltan, n_ok, n_ver = set(), 0, 0

def procesar(par):
    global n_ok, n_ver
    for run in par.runs:
        t = run.text; m = RX.match(t)
        if m:
            k = m.group(1); en = k.endswith("_en"); k0 = k[:-3] if en else k
            if k0 not in M: faltan.add(k0); continue
            v = M[k0]
            if en: v = v.replace(",", ".").replace("−", "-")
            run.text = v; run.font.highlight_color = None; n_ok += 1; continue
        g = FG.match(t)
        if g:
            ruta = os.path.join(carpeta, g.group(1))
            if not os.path.exists(ruta): faltan.add(g.group(1)); continue
            run.text = ""; run.add_picture(ruta, width=Cm(15.5)); run.font.highlight_color = None; n_ok += 1
        elif t.startswith("[VERIFICAR"): n_ver += 1

def recorrer(d):
    for p in d.paragraphs: procesar(p)
    for tb in d.tables:
        for row in tb.rows:
            for c in row.cells:
                for p in c.paragraphs: procesar(p)
recorrer(doc); doc.save(dst)
print(f"Marcadores sustituidos: {n_ok}")
print(f"Marcadores [VERIFICAR TRAS EJECUCIÓN] pendientes de revisión manual: {n_ver}")
if faltan: print("CLAVES AUSENTES EN marcadores.json:", sorted(faltan)); sys.exit(1)
