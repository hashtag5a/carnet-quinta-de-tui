#!/usr/bin/env python3
"""Hojas con los fondos numerados que manda por Telegram la función carteis-fondo. Mismo orden y nombres que FONDOS allí."""
import os
from PIL import Image, ImageDraw, ImageFont, ImageOps
AQUI = os.path.dirname(os.path.abspath(__file__))
F = os.path.join(AQUI, '..', '..', 'docs', 'panel', 'fondos')
SEMPRE = [('tui-aloia', 'Monte Aloia'), ('tui-catedral', 'Catedral'), ('tui-ponte', 'Ponte'), ('tui-casco', 'Casco vello'),
          ('futsal-pista', 'Pista'), ('futsal-porteria', 'Portería'), ('futsal-pizarra', 'Encerado'), ('futsal-balon', 'Balón'),
          ('patrocinadores', 'Patrocinadores')]
TEMPADA = {'': [], 'nadal': [('navidad', 'Nadal neve'), ('navidad-elegante', 'Nadal verde'), ('navidad-juvenil', 'Nadal neon')],
           'magosto': [('magosto', 'Magosto')], 'samain': [('samain', 'Samaín')]}
fonte = lambda t: ImageFont.truetype(os.path.join(AQUI, 'fuentes', 'Oswald.ttf'), t)
for nome, extra in TEMPADA.items():
    lista = extra + SEMPRE
    cols = 4 if len(lista) > 10 else 5
    filas = -(-len(lista) // cols)
    W, H, G, T = 300, 470, 16, 60
    W0 = Image.new('RGB', (cols * (W + G) + G, filas * (H + T + G) + G), '#f4f1ea')
    d = ImageDraw.Draw(W0)
    for i, (f, n) in enumerate(lista):
        ruta = os.path.join(F, {'tui-ponte': 'tui-puente', 'patrocinadores': 'patrocinadores-story'}.get(f, f) + '.jpg')
        x, y = G + i % cols * (W + G), G + i // cols * (H + T + G)
        W0.paste(ImageOps.fit(Image.open(ruta).convert('RGB'), (W, H)), (x, y))
        d.text((x + W / 2, y + H + T / 2), f'{i + 1}. {n}', font=fonte(32), fill='#1b1b1b', anchor='mm')
    W0.save(os.path.join(AQUI, 'mostras', f'fondos{"-" + nome if nome else ""}.jpg'), quality=88)
