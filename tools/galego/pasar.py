#!/usr/bin/env python3
"""Pasa ao galego os textos da app do carné: aplica os pares «castelán ⇒ galego» de pares-*.txt.

Uso: python3 tools/galego/pasar.py [--sobran]   (desde a raíz do repositorio)

Pódese lanzar as veces que faga falta: o que xa está en galego queda igual. Se outra rama traía textos
en castelán, lánzao despois de fusionala. --sobran di que pares non atopou en ningún ficheiro.
"""
import glob, os, re, sys

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(os.path.dirname(AQUI))
FICHEIROS = ["docs/index.html", "docs/pedido/index.html", "docs/manifest.webmanifest", "docs/sw.js",
             "supabase/functions/tienda-aviso/index.ts"]
SALTO = {'<script src="config.js"></script>'}  # pares nos que \n é un salto de liña de verdade

pares = {}
for f in sorted(glob.glob(os.path.join(AQUI, "pares-*.txt"))):
    for n, l in enumerate(open(f, encoding="utf-8"), 1):
        l = l.rstrip("\n")
        if not l:
            continue
        if l.count(" ⇒ ") != 1:
            sys.exit(f"{f}:{n}: falta o separador « ⇒ »")
        es, gl = l.split(" ⇒ ")
        if es in SALTO:
            gl = gl.replace("\\n", "\n")
        pares[es] = gl

rx = re.compile("|".join(re.escape(k) for k in sorted(pares, key=len, reverse=True)))
usados = set()
for rel in FICHEIROS:
    p = os.path.join(RAIZ, rel)
    antes = open(p, encoding="utf-8", newline="").read()

    def cambia(m):
        es, gl = m.group(0), pares[m.group(0)]
        usados.add(es)
        # Non repetir cando o galego contén o castelán e xa está posto
        return es if es in gl and antes.startswith(gl, m.start() - gl.index(es)) else gl

    despois = rx.sub(cambia, antes)
    if despois != antes:
        open(p, "w", encoding="utf-8", newline="").write(despois)
        print("cambiado:", rel)
if "--sobran" in sys.argv:
    for k in pares:
        if k not in usados:
            print("sen atopar:", k[:160])
