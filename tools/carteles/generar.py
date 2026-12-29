#!/usr/bin/env python3
"""Genera los carteles del fin de semana de A Quinta para redes.

Lee los partidos y escudos que los bots de Futgal dejaron en el panel (Supabase carnet-quinta-de-tui)
y los fondos de docs/panel/fondos, y dibuja con el mismo motor que la app. No usa ningún otro proyecto:
  - Feed 4:5 (1080x1350), 3 partidos por imagen
  - Story 9:16 (1080x1920), 3 partidos por imagen
  - Story 9:16 con todos los partidos

Uso:
  python3 tools/carteles/generar.py --panel panel.json --escudos-panel escudos_panel.json \
      [--fondo navidad-juvenil] [--patrocinadores] [--finde 2026-11-14] [--salida carteles] [--instagram]

panel.json   lista [{col, id, data}] de panel_docs (cols partidos, equipos, pabellones)
escudos_panel.json filas [{id, data}] de panel_docs col «escudos» (los baja el bot futgal-escudos)
--fondo      (opcional) nombre de una imagen de docs/panel/fondos, sin .jpg; --dim cuánto se oscurece (0 a 1)
--patrocinadores pinta encima del fondo la marca de agua de los patrocinadores
--instagram  solo horas oficiales (Futgal o confirmadas en el panel) y, en <salida>/instagram, lo que se publica:
             01.jpg, 02.jpg… (carrusel 4:5) y story.jpg (cartel general 9:16, con aire para los botones de Instagram)
--finde      el sábado del fin de semana (por defecto, el próximo; si hoy es sáb/dom, este)
Necesita: playwright de Python con Chromium.
"""
import argparse, base64, re, datetime as dt, functools, http.server, json, os, sys, threading, urllib.parse, urllib.request, zipfile

AQUI = os.path.dirname(os.path.abspath(__file__))
FONDOS = os.path.join(AQUI, '..', '..', 'docs', 'panel', 'fondos')
STORAGE_PANEL = 'https://lctgskyabnkowrlgolhv.supabase.co/storage/v1/object/public/escudos/'  # bot futgal-escudos


# cuánto se oscurece cada fondo (lo mismo que tiene puesto el panel)
DIM = {'futsal-balon': .1, 'futsal-pista': .1, 'futsal-pizarra': .25, 'futsal-porteria': .15, 'magosto': .35, 'navidad': .4,
       'navidad-elegante': .12, 'navidad-juvenil': .3, 'patrocinadores': .15, 'samain': .3, 'tui-aloia': .2, 'tui-casco': .15,
       'tui-catedral': .15, 'tui-puente': .15}


def preparar_fondo(nombre, marca, formato, destino):
    """Recorta el fondo a su formato («post» 4:5 o «story» 9:16) y le pone la marca de los patrocinadores si toca."""
    from PIL import Image, ImageOps
    propio = os.path.join(FONDOS, f'{nombre}-{formato}.jpg')
    im = Image.open(propio if os.path.exists(propio) else os.path.join(FONDOS, nombre + '.jpg')).convert('RGB')
    im = ImageOps.fit(im, (1080, 1350 if formato == 'post' else 1920), Image.LANCZOS)
    if marca and nombre != 'patrocinadores':
        capa = Image.open(os.path.join(FONDOS, f'marca-{formato}.png')).convert('RGBA').resize(im.size)
        im.paste(capa, (0, 0), capa)
    im.save(destino, 'JPEG', quality=93)


def encajar(datos_jpg, ancho, alto):
    """Si hay tantos partidos que el cartel sale más alto que el formato, lo encoge y rellena los lados."""
    import io
    from PIL import Image, ImageFilter, ImageOps
    im = Image.open(io.BytesIO(datos_jpg)).convert('RGB')
    if im.size != (ancho, alto):
        base = ImageOps.fit(im, (ancho, alto)).filter(ImageFilter.GaussianBlur(40))
        im = ImageOps.contain(im, (ancho, alto), Image.LANCZOS)
        base.paste(im, ((ancho - im.width) // 2, (alto - im.height) // 2))
        im = base
    out = io.BytesIO()
    im.save(out, 'JPEG', quality=93)
    return out.getvalue()


def proximo_sabado(hoy):
    wd = hoy.weekday()  # lun=0 … dom=6
    if wd == 6:
        return hoy - dt.timedelta(days=1)
    return hoy + dt.timedelta(days=(5 - wd))


def a_partidos(panel, sabado, solo_oficial=False):
    C = {'partidos': {}, 'equipos': {}, 'pabellones': {}}
    for r in panel:
        if r.get('col') in C:
            C[r['col']][r['id']] = r['data']
    desde, hasta = (sabado - dt.timedelta(days=1)).isoformat(), (sabado + dt.timedelta(days=1)).isoformat()
    teams, matches, fuera = {}, [], []
    for pid, p in C['partidos'].items():
        f = p.get('fecha') or ''
        if not (desde <= f <= hasta) or p.get('estado') in ('cancelado', 'aplazado'):
            continue
        e = C['equipos'].get(p.get('equipoId'))
        if not e:
            fuera.append(f"{f} {p.get('rival', '?')}: equipo «{p.get('equipoId')}» no está en el panel")
            continue
        hora = (p.get('hora') or p.get('futgalHora') or '').strip()
        if p.get('casa'):
            pab = C['pabellones'].get(p.get('pabellonId') or '', {}).get('nombre', '')
            venue = p.get('futgalCampo') or pab
        else:
            venue = p.get('lugar') or p.get('futgalCampo') or ''
        if not hora or not venue:
            fuera.append(f"{f} {e.get('categoria', '')} {e.get('nombre', '')} – {p.get('rival', '?')}: falta {'la hora' if not hora else 'el pabellón'}")
            continue
        if solo_oficial and p.get('casa') and not p.get('futgalHora') and p.get('estado') != 'confirmado':
            fuera.append(f"{f} {e.get('categoria', '')} {e.get('nombre', '')} – {p.get('rival', '?')}: la hora ({hora}) es una propuesta, aún no está en Futgal")
            continue
        teams[p['equipoId']] = {'id': p['equipoId'], 'name': e.get('nombre') or 'A Quinta F.S.', 'category': e.get('categoria', ''), 'sponsor': ''}
        jor = str(p.get('jornadaFutgal') or '').strip()
        matches.append({'id': pid, 'team_id': p['equipoId'], 'opponent': p.get('rival') or 'Rival', 'opponent_sponsor': None,
                        'opponent_logo_path': None, 'match_date': f, 'match_time': hora[:5] + ':00', 'venue': venue,
                        'is_home': bool(p.get('casa')), 'group_name': e.get('categoria', ''),
                        'round': int(jor) if jor.isdigit() else None, 'estado': p.get('estado')})
    return matches, list(teams.values()), fuera


def archivo(p):
    return re.sub(r'[^A-Za-z0-9._-]', '_', p)  # igual que en cartel.html


def limpiar_escudo(ruta):
    """Escudos de Futgal: los agranda a 400 px y quita el fondo blanco que toca los bordes.

    Se agranda antes de recortar para que el borde salga suave, y se tiran las motas
    sueltas que deja la compresión del JPG.
    """
    try:
        from PIL import Image, ImageChops, ImageDraw, ImageFilter
        im = Image.open(ruta).convert('RGBA')
        f = max(1, 400 / max(im.size))
        im = im.resize((round(im.size[0] * f), round(im.size[1] * f)), Image.LANCZOS)
        w, h = im.size
        r, g, b, alfa = im.split()
        # 255 = casi blanco (o ya transparente); con un marco para que el relleno rodee el escudo
        claro = ImageChops.darker(ImageChops.darker(r, g), b).point(lambda v: 255 if v > 232 else 0)
        claro = ImageChops.lighter(claro, alfa.point(lambda v: 0 if v else 255))
        zona = Image.new('L', (w + 2, h + 2), 255)
        zona.paste(claro, (1, 1))
        ImageDraw.floodfill(zona, (0, 0), 128)
        dentro = zona.point(lambda v: 0 if v == 128 else 255)
        # motas: trozos sueltos de menos del 1 % del trozo mayor
        resto, trozos = dentro.copy(), []
        while resto.getbbox():
            x0, y0, x1, _ = resto.getbbox()
            x = next(x for x in range(x0, x1) if resto.getpixel((x, y0)))
            ImageDraw.floodfill(resto, (x, y0), 77)
            trozo = resto.point(lambda v: 255 if v == 77 else 0)
            trozos.append((trozo.histogram()[255], trozo))
            resto = resto.point(lambda v: 0 if v == 77 else v)
        if trozos:
            mayor = max(n for n, _ in trozos)
            mascara = Image.new('L', dentro.size, 0)
            for n, trozo in trozos:
                if n >= mayor * 0.01:
                    mascara = ImageChops.lighter(mascara, trozo)
            mascara = mascara.filter(ImageFilter.GaussianBlur(1.2)).crop((1, 1, w + 1, h + 1))
            im.putalpha(ImageChops.darker(alfa, mascara))
            im = im.crop(im.getbbox())
        im.save(ruta, 'PNG')
    except Exception:
        pass


def descargar(paths, carpeta):
    os.makedirs(carpeta, exist_ok=True)
    fallos = []
    for p in sorted({x for x in paths if x}):
        dest = os.path.join(carpeta, archivo(p))
        if os.path.exists(dest):
            continue
        url = STORAGE_PANEL + urllib.parse.quote(p)
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                open(dest, 'wb').write(r.read())
            limpiar_escudo(dest)
        except Exception as ex:  # el cartel sale igual, con iniciales
            fallos.append(f'{p}: {ex}')
    return fallos


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--panel', required=True)
    ap.add_argument('--escudos', help=argparse.SUPPRESS)  # app antigua: se acepta y se ignora
    ap.add_argument('--escudos-panel', required=True)
    ap.add_argument('--fondo')
    ap.add_argument('--dim', type=float)
    ap.add_argument('--patrocinadores', action='store_true')
    ap.add_argument('--instagram', action='store_true')
    ap.add_argument('--finde')
    ap.add_argument('--salida', default='carteles')
    a = ap.parse_args()

    hoy = dt.date.today()
    sabado = dt.date.fromisoformat(a.finde) if a.finde else proximo_sabado(hoy)
    panel = json.load(open(a.panel, encoding='utf-8'))
    crests = []
    for r in json.load(open(a.escudos_panel, encoding='utf-8')) or []:
        d = r.get('data', r)
        if d.get('path'):
            crests.append({'name': d.get('nombre') or d.get('nombreFutgal') or '', 'aliases': [x for x in [d.get('nombreFutgal')] if x],
                           'logo_path': d['path'], 'is_own': bool(d.get('propio')), 'short_name': None})
    fondo = None
    if a.fondo:
        if a.fondo not in DIM:
            ap.error(f'no existe el fondo {a.fondo}; hay: ' + ', '.join(DIM))
        fondo = {'name': a.fondo, 'image_path': 'fondo-story.jpg', 'image_feed_path': 'fondo-post.jpg', 'dim': DIM[a.fondo] if a.dim is None else a.dim}

    matches, teams, fuera = a_partidos(panel, sabado, a.instagram)
    informe = {'finde': sabado.isoformat(), 'partidos': len(matches), 'sin_confirmar_en_panel': sum(m['estado'] != 'confirmado' for m in matches),
               'fuera_del_cartel': fuera, 'sin_escudo': [], 'avisos': [], 'archivos': []}
    if not matches:
        informe['avisos'].append('No hay partidos con hora y pabellón para ese fin de semana.')
        print(json.dumps(informe, ensure_ascii=False, indent=1))
        return 2

    esc_dir = os.path.join(AQUI, 'escudos')
    paths = [c.get('logo_path') for c in crests]
    informe['avisos'] += [f'No se pudo descargar {x}' for x in descargar(paths, esc_dir)]
    if fondo:
        for formato in ('story', 'post'):
            preparar_fondo(a.fondo, a.patrocinadores, formato, os.path.join(esc_dir, f'fondo-{formato}.jpg'))
    crests = [c for c in crests if c.get('logo_path') and os.path.exists(os.path.join(esc_dir, archivo(c['logo_path'])))]
    datos = {'matches': matches, 'teams': teams, 'crests': crests,
             'background': fondo}

    salida = os.path.abspath(a.salida)
    os.makedirs(salida, exist_ok=True)

    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *x): pass
        def guess_type(self, p): return 'text/javascript' if p.endswith(('.js', '.mjs')) else super().guess_type(p)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=AQUI))
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        chrome = os.environ.get('CHROME_BIN') or '/opt/pw-browsers/chromium'  # el preinstalado en la nube
        b = p.chromium.launch(executable_path=chrome if os.path.exists(chrome) else None)
        pg = b.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/cartel.html')
        pg.wait_for_function('window.ready', timeout=30000)
        missing = set()
        for fmt, batch in [('4:5', '3'), ('9:16', '3'), ('9:16', 'all')]:
            r = pg.evaluate('([d, o]) => window.render(d, o)', [datos, {'format': fmt, 'batch': batch}])
            missing.update(r['missing'])
            for im in r['images']:
                ruta = os.path.join(salida, im['name'])
                open(ruta, 'wb').write(base64.b64decode(im['data'].split(',')[1]))
                informe['archivos'].append(ruta)
        if a.instagram:
            orden = sorted(matches, key=lambda m: (m['match_date'], m['match_time']))
            def pinta(ms, **o):
                r = pg.evaluate('([d, o]) => window.render(d, o)', [{**datos, 'matches': ms}, o])
                return [base64.b64decode(im['data'].split(',')[1]) for im in r['images']]
            paginas = pinta(matches, format='4:5', batch='3')
            if 2 <= len(matches) <= 3:      # uno general y uno por partido
                laminas = paginas + [pinta([m], format='4:5', batch='3')[0] for m in orden]
            elif 3 < len(matches) <= 8:     # general y de 3 en 3
                laminas = pinta(matches, format='4:5', batch='all') + paginas
            else:                           # con más de 8, el general no se leería en el feed
                laminas = paginas
            ig = os.path.join(salida, 'instagram')
            os.makedirs(ig, exist_ok=True)
            for viejo in os.listdir(ig):
                os.remove(os.path.join(ig, viejo))
            informe['carrusel'], informe['story'] = [], os.path.join(ig, 'story.jpg')
            for n, lam in enumerate(laminas[:10], 1):   # Instagram admite 10
                informe['carrusel'].append(os.path.join(ig, f'{n:02d}.jpg'))
                open(informe['carrusel'][-1], 'wb').write(encajar(lam, 1080, 1350))
            open(informe['story'], 'wb').write(encajar(pinta(matches, format='9:16', batch='all', safe=150)[0], 1080, 1920))
            cat = {t['id']: f"{t['category']} {t['name']}" for t in teams}
            informe['lista'] = [{'id': m['id'], 'equipo': cat[m['team_id']], 'rival': m['opponent'], 'fecha': m['match_date'],
                                 'hora': m['match_time'][:5], 'pabellon': m['venue'], 'casa': m['is_home']} for m in orden]
        b.close()
        if errs:
            informe['avisos'] += errs
    srv.shutdown()

    informe['sin_escudo'] = sorted(missing)
    zp = os.path.join(salida, f'carteles-a-quinta-{sabado.isoformat()}.zip')
    with zipfile.ZipFile(zp, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in informe['archivos']:
            z.write(f, os.path.basename(f))
    informe['zip'] = zp
    print(json.dumps(informe, ensure_ascii=False, indent=1))
    return 0


if __name__ == '__main__':
    sys.exit(main())
