/* Dibujos que cobran vida · Quinta de Tui Futsal
   - Dibujos.abrir(file)      -> canvas con el dibujo (foto, JPG, PNG, WebP, GIF, BMP, SVG, HEIC/HEIF del móvil o PDF)
   - Dibujos.recortar(canvas) -> el dibujo sin el papel, tal cual (o la hoja entera si se pide)
   - new Dibujos.Escena(canvas, pegatina, {nombre, numero}) -> animación: sale de la nevera, salta a la pista y levanta su carnet
   - escena.grabar() -> vídeo (MP4 donde se pueda, si no WebM) para guardar o mandar por WhatsApp
   Sin servidor: todo se hace en el móvil. */
(function(){
'use strict';
const LIB = {
  // copias propias (heic2any 0.0.4 MIT, pdf.js 3.11.174 Apache-2.0): no dependen de servicios externos
  heic: 'vendor/heic2any.min.js',
  pdf: 'vendor/pdf.min.js',
  pdfw: 'vendor/pdf.worker.min.js'
};
const MAX = 1600;
const cargados = {};
function script(src){
  if(cargados[src]) return cargados[src];
  return cargados[src] = new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = ok; s.onerror = () => { delete cargados[src]; ko(new Error('No se pudo preparar el lector de este formato. Inténtalo de nuevo.')); };
    document.head.appendChild(s);
  });
}
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const ctx = c => c.getContext('2d', {willReadFrequently: true});

/* ---------- abrir cualquier formato ---------- */
function aCanvas(src, w, h){
  const k = Math.min(1, MAX / Math.max(w, h));
  const c = mk(w * k, h * k), g = ctx(c);
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // PNG/SVG transparentes: como si fuera papel
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
function porImg(blob){
  return new Promise((ok, ko) => {
    const u = URL.createObjectURL(blob), im = new Image();
    im.onload = () => { const w = im.naturalWidth || 1200, h = im.naturalHeight || 1200; const c = aCanvas(im, w, h); URL.revokeObjectURL(u); ok(c); };
    im.onerror = () => { URL.revokeObjectURL(u); ko(new Error('img')); };
    im.src = u;
  });
}
async function imagen(blob){
  if(window.createImageBitmap && !/svg/.test(blob.type || '')){
    try{ const b = await createImageBitmap(blob, {imageOrientation: 'from-image'}); const c = aCanvas(b, b.width, b.height); b.close && b.close(); return c; }catch(e){}
  }
  return porImg(blob);
}
async function cabecera(file){
  try{ return new Uint8Array(await file.slice(0, 32).arrayBuffer()); }catch(e){ return new Uint8Array(0); }
}
const txt = (u, a, b) => String.fromCharCode.apply(null, Array.from(u.slice(a, b)));
async function abrir(file){
  if(!file) throw new Error('No has elegido ningún archivo');
  if(file.size > 40 * 1024 * 1024) throw new Error('El archivo es demasiado grande (máximo 40 MB)');
  const nombre = (file.name || '').toLowerCase(), tipo = (file.type || '').toLowerCase();
  const cab = await cabecera(file);
  const esPdf = tipo === 'application/pdf' || /\.pdf$/.test(nombre) || txt(cab, 0, 5) === '%PDF-';
  if(esPdf) return pdf(file);
  const marca = txt(cab, 4, 12);
  const esHeic = /hei[cf]|avci/.test(tipo) || /\.(heic|heif)$/.test(nombre) || /^ftyp(heic|heix|hevc|hevx|mif1|msf1)/.test(marca);
  try{ return await imagen(file); }
  catch(e){ if(!esHeic) throw new Error('Este archivo no se puede abrir. Prueba con una foto del dibujo (JPG, PNG, HEIC) o un PDF.'); }
  await script(LIB.heic);
  let out = await window.heic2any({blob: file, toType: 'image/jpeg', quality: 0.92});
  if(Array.isArray(out)) out = out[0];
  return imagen(out);
}
async function pdf(file){
  await script(LIB.pdf);
  const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = LIB.pdfw;
  const doc = await lib.getDocument({data: new Uint8Array(await file.arrayBuffer())}).promise;
  const pag = await doc.getPage(1), v0 = pag.getViewport({scale: 1});
  const k = Math.min(4, MAX / Math.max(v0.width, v0.height)), v = pag.getViewport({scale: k});
  const c = mk(v.width, v.height), g = ctx(c);
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await pag.render({canvasContext: g, viewport: v}).promise;
  doc.destroy && doc.destroy();
  return c;
}

/* ---------- quitar el papel ---------- */
function recortar(src, opc){
  opc = opc || {};
  const T = 760, k = Math.min(1, T / Math.max(src.width, src.height));
  const W = Math.round(src.width * k), H = Math.round(src.height * k);
  const c = mk(W, H), g = ctx(c); g.drawImage(src, 0, 0, W, H);
  const id = g.getImageData(0, 0, W, H), d = id.data, N = W * H;
  const L = new Float32Array(N), Cr = new Float32Array(N);
  for(let i = 0, p = 0; i < N; i++, p += 4){
    const r = d[p], gg = d[p + 1], b = d[p + 2];
    L[i] = 0.299 * r + 0.587 * gg + 0.114 * b;
    Cr[i] = Math.max(r, gg, b) - Math.min(r, gg, b);
  }
  // Fondo local (el papel con sus sombras): máximo por celdas, ampliado a los vecinos y suavizado
  const cs = Math.max(8, Math.round(Math.max(W, H) / 48)), gw = Math.ceil(W / cs), gh = Math.ceil(H / cs);
  const cel = new Float32Array(gw * gh), celC = new Float32Array(gw * gh).fill(255);
  for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){
    const i = y * W + x, j = ((y / cs) | 0) * gw + ((x / cs) | 0);
    if(L[i] > cel[j]){ cel[j] = L[i]; }
    if(L[i] > 0.9 * cel[j] && Cr[i] < celC[j]) celC[j] = Cr[i];
  }
  const R = 4, mx = new Float32Array(gw * gh), mc = new Float32Array(gw * gh);
  for(let y = 0; y < gh; y++) for(let x = 0; x < gw; x++){
    let m = 0, mm = 255;
    for(let yy = Math.max(0, y - R); yy <= Math.min(gh - 1, y + R); yy++) for(let xx = Math.max(0, x - R); xx <= Math.min(gw - 1, x + R); xx++){
      const v = cel[yy * gw + xx]; if(v > m) m = v; const w2 = celC[yy * gw + xx]; if(w2 < mm) mm = w2;
    }
    mx[y * gw + x] = m; mc[y * gw + x] = mm;
  }
  const sm = new Float32Array(gw * gh);
  for(let y = 0; y < gh; y++) for(let x = 0; x < gw; x++){
    let s = 0, n = 0;
    for(let yy = Math.max(0, y - 1); yy <= Math.min(gh - 1, y + 1); yy++) for(let xx = Math.max(0, x - 1); xx <= Math.min(gw - 1, x + 1); xx++){ s += mx[yy * gw + xx]; n++; }
    sm[y * gw + x] = s / n;
  }
  const fondo = (x, y) => { // bilineal
    const fx = Math.min(gw - 1.001, Math.max(0, x / cs - 0.5)), fy = Math.min(gh - 1.001, Math.max(0, y / cs - 0.5));
    const x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0, x1 = Math.min(gw - 1, x0 + 1), y1 = Math.min(gh - 1, y0 + 1);
    return (sm[y0 * gw + x0] * (1 - ax) + sm[y0 * gw + x1] * ax) * (1 - ay) + (sm[y1 * gw + x0] * (1 - ax) + sm[y1 * gw + x1] * ax) * ay;
  };
  const B = new Float32Array(N), tinta = new Uint8Array(N), papelC = mc.reduce((a, b) => a + b, 0) / mc.length;
  for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){
    const i = y * W + x, b = Math.max(40, fondo(x, y)); B[i] = b;
    const s = Math.max((b - L[i]) / Math.max(b * 0.3, 24), (Cr[i] - papelC - 14) / 55);
    tinta[i] = s > 0.32 ? 1 : 0;
  }
  // Piezas sueltas: se quitan motas, la mesa y el borde de la hoja
  const lab = new Int32Array(N).fill(-1), piezas = [], cola = new Int32Array(N), mb = Math.round(Math.min(W, H) * 0.06);
  for(let s0 = 0; s0 < N; s0++){
    if(!tinta[s0] || lab[s0] >= 0) continue;
    const id2 = piezas.length; let qh = 0, qt = 0; cola[qt++] = s0; lab[s0] = id2;
    const P = {n: 0, borde: 0, toca: false, x0: W, y0: H, x1: 0, y1: 0};
    while(qh < qt){
      const i = cola[qh++], x = i % W, y = (i / W) | 0; P.n++;
      if(x < mb || y < mb || x >= W - mb || y >= H - mb) P.borde++;
      if(x === 0 || y === 0 || x === W - 1 || y === H - 1) P.toca = true;
      if(x < P.x0) P.x0 = x; if(x > P.x1) P.x1 = x; if(y < P.y0) P.y0 = y; if(y > P.y1) P.y1 = y;
      const v = [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1];
      for(let q = 0; q < 8; q++){ const j = v[q]; if(j < 0 || j >= N || lab[j] >= 0 || !tinta[j]) continue; const jx = j % W; if(Math.abs(jx - x) > 1) continue; lab[j] = id2; cola[qt++] = j; }
    }
    piezas.push(P);
  }
  const vale = piezas.map(P => {
    const bw = P.x1 - P.x0 + 1, bh = P.y1 - P.y0 + 1;
    if(P.toca && P.borde > P.n * 0.25) return false;                          // mesa o fondo de la foto
    if(bw > W * 0.8 && bh > H * 0.8 && P.n < bw * bh * 0.2) return false;     // contorno de la hoja
    return true;
  });
  const grande = Math.max(1, ...piezas.map((P, i) => vale[i] ? P.n : 0));
  const minimo = Math.max(30, grande * 0.012);
  for(let i = 0; i < N; i++){ const l = lab[i]; tinta[i] = l >= 0 && vale[l] && piezas[l].n >= minimo ? 1 : 0; }
  // Cierra huecos pequeños del trazo y rellena lo que queda dentro (la cara, la camiseta en blanco…)
  const r = Math.max(2, Math.round(Math.max(W, H) / 260));
  const gordo = dilatar(tinta, W, H, r);
  const fuera = new Uint8Array(N); let qh = 0, qt = 0;
  const empuja = i => { if(!gordo[i] && !fuera[i]){ fuera[i] = 1; cola[qt++] = i; } };
  for(let x = 0; x < W; x++){ empuja(x); empuja((H - 1) * W + x); }
  for(let y = 0; y < H; y++){ empuja(y * W); empuja(y * W + W - 1); }
  while(qh < qt){ const i = cola[qh++], x = i % W; if(x > 0) empuja(i - 1); if(x < W - 1) empuja(i + 1); if(i >= W) empuja(i - W); if(i < N - W) empuja(i + W); }
  // Sin halo de papel: lo que no es trazo y queda pegado al exterior, fuera
  const cerca = dilatar(fuera, W, H, r + 1);
  const dentro = new Uint8Array(N); let hay = 0;
  for(let i = 0; i < N; i++) if(!fuera[i] && (tinta[i] || !cerca[i])){ dentro[i] = 1; hay++; }
  const entera = opc.hoja || hay < N * 0.004;
  // Colores limpios: el papel pasa a blanco y los colores ganan viveza
  for(let i = 0, p = 0; i < N; i++, p += 4){
    const f = 255 / Math.max(60, B[i]);
    for(let q = 0; q < 3; q++) d[p + q] = Math.min(255, Math.max(0, (d[p + q] * f - 8) * 1.06));
    d[p + 3] = entera ? 255 : (dentro[i] ? 255 : 0);
  }
  if(!entera) for(let y = 1; y < H - 1; y++) for(let x = 1; x < W - 1; x++){ // borde suave
    const i = y * W + x; if(!dentro[i]) continue;
    let n = 0; for(let yy = -1; yy <= 1; yy++) for(let xx = -1; xx <= 1; xx++) n += dentro[i + yy * W + xx];
    if(n < 9) d[i * 4 + 3] = Math.round(255 * (0.35 + 0.65 * n / 9));
  }
  g.putImageData(id, 0, 0);
  // Encuadre
  let x0 = 0, y0 = 0, x1 = W - 1, y1 = H - 1;
  if(!entera){
    x0 = W; y0 = H; x1 = 0; y1 = 0;
    for(let y = 0; y < H; y++) for(let x = 0; x < W; x++) if(dentro[y * W + x]){ if(x < x0) x0 = x; if(x > x1) x1 = x; if(y < y0) y0 = y; if(y > y1) y1 = y; }
  }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, m = 4;
  const out = mk(bw + m * 2, bh + m * 2);
  ctx(out).drawImage(c, x0, y0, bw, bh, m, m, bw, bh); // el dibujo tal cual, sin borde
  out.hoja = entera;
  out.rel = {x: (x0 - m) / W, y: (y0 - m) / H, w: (bw + m * 2) / W, h: (bh + m * 2) / H}; // dónde estaba en la hoja (0..1)
  return out;
}
function dilatar(m, W, H, r){
  const a = new Uint8Array(W * H), b = new Uint8Array(W * H);
  for(let y = 0; y < H; y++){ let last = -1e9; for(let x = 0; x < W; x++){ if(m[y * W + x]) last = x; if(x - last <= r) a[y * W + x] = 1; } last = 1e9; for(let x = W - 1; x >= 0; x--){ if(m[y * W + x]) last = x; if(last - x <= r) a[y * W + x] = 1; } }
  for(let x = 0; x < W; x++){ let last = -1e9; for(let y = 0; y < H; y++){ if(a[y * W + x]) last = y; if(y - last <= r) b[y * W + x] = 1; } last = 1e9; for(let y = H - 1; y >= 0; y--){ if(a[y * W + x]) last = y; if(last - y <= r) b[y * W + x] = 1; } }
  return b;
}
function aBlob(canvas, tipo, q){ return new Promise((ok, ko) => canvas.toBlob(b => b ? ok(b) : ko(new Error('No se pudo guardar el dibujo')), tipo || 'image/png', q)); }
async function desdeBlob(blob){ // una pegatina ya guardada
  // imagen() pinta fondo blanco; la pegatina tiene transparencia, así que se carga tal cual
  const b = window.createImageBitmap ? await createImageBitmap(blob).catch(() => null) : null;
  if(b){ const o = mk(b.width, b.height); o.getContext('2d').drawImage(b, 0, 0); return o; }
  return new Promise((ok, ko) => { const u = URL.createObjectURL(blob), im = new Image(); im.onload = () => { const o = mk(im.naturalWidth, im.naturalHeight); o.getContext('2d').drawImage(im, 0, 0); URL.revokeObjectURL(u); ok(o); }; im.onerror = ko; im.src = u; });
}

/* ---------- esqueleto: busca cabeza, cuerpo, brazos y piernas en el propio dibujo ----------
   Devuelve null si no parece una figura con dos piernas (entonces se usa el movimiento sencillo). */
function esqueleto(p){
  const W = p.width, H = p.height, a = ctx(p).getImageData(0, 0, W, H).data, N = W * H;
  const on = new Uint8Array(N); for(let i = 0; i < N; i++) on[i] = a[i * 4 + 3] > 100 ? 1 : 0;
  // pieza principal (lo demás, como un balón o el suelo pintado, se mueve con el cuerpo)
  const lab = new Int32Array(N).fill(-1), cola = new Int32Array(N); let mejor = -1, mejorN = 0, nl = 0;
  for(let s0 = 0; s0 < N; s0++){
    if(!on[s0] || lab[s0] >= 0) continue; let qh = 0, qt = 0, n = 0; cola[qt++] = s0; lab[s0] = nl;
    while(qh < qt){ const i = cola[qh++], x = i % W; n++;
      for(const j of [i - 1, i + 1, i - W, i + W]){ if(j < 0 || j >= N || lab[j] >= 0 || !on[j]) continue; if(Math.abs((j % W) - x) > 1) continue; lab[j] = nl; cola[qt++] = j; } }
    if(n > mejorN){ mejorN = n; mejor = nl; } nl++;
  }
  if(mejor < 0) return null;
  const M = new Uint8Array(N); let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for(let i = 0; i < N; i++) if(lab[i] === mejor){ M[i] = 1; const x = i % W, y = (i / W) | 0; if(x < x0) x0 = x; if(x > x1) x1 = x; if(y < y0) y0 = y; if(y > y1) y1 = y; }
  const h = y1 - y0 + 1, w = x1 - x0 + 1;
  if(h < 40 || w < 20) return null;
  const tramos = y => { const r = []; let ini = -1; for(let x = x0; x <= x1 + 1; x++){ const v = x <= x1 && M[y * W + x]; if(v && ini < 0) ini = x; if(!v && ini >= 0){ if(x - ini >= 2) r.push([ini, x - 1]); ini = -1; } } return r; };
  // Piernas: la franja más alta de la mitad de abajo donde el dibujo se parte en dos tramos
  let cadera = -1, pies = -1;
  { let ini = -1, hueco = 0, mejorL = 0;
    for(let y = y1; y > y0 + h * 0.4; y--){
      const r = tramos(y), dos = r.length >= 2 && r[r.length - 1][0] - r[0][1] > 1;
      if(dos){ if(ini < 0) ini = y; hueco = 0; const l = ini - y; if(l > mejorL){ mejorL = l; pies = ini; cadera = y; } }
      else if(ini >= 0 && ++hueco > Math.max(2, h * 0.01)){ ini = -1; hueco = 0; }
    }
  }
  if(pies < 0 || pies - cadera < h * 0.08) return null;
  // posición de cada pierna: mediana de los tramos de arriba (cadera) y de abajo (pies) de la franja
  const med = v => { v = v.filter(Number.isFinite).sort((u, q) => u - q); return v.length ? v[v.length >> 1] : NaN; };
  const lado = (ya, yb) => { const I = [], D = []; for(let y = ya; y <= yb; y++){ const r = tramos(y); if(r.length < 2) continue; I.push((r[0][0] + r[0][1]) / 2); D.push((r[r.length - 1][0] + r[r.length - 1][1]) / 2); } return [med(I), med(D)]; };
  const zona = pies - cadera, arriba = lado(cadera, cadera + Math.round(zona * 0.3)), abajo = lado(pies - Math.round(zona * 0.3), pies);
  if(!(arriba[1] - arriba[0] > w * 0.05)) return null;
  const cxI = arriba[0], cxD = arriba[1], cx = (cxI + cxD) / 2;
  let fI = abajo[0], fD = abajo[1]; if(!(fD - fI > w * 0.03)){ fI = cxI; fD = cxD; }
  const pieI = [fI, pies], pieD = [fD, pies];
  // Cuerpo: el tramo que pasa por el centro
  const centro = y => { const r = tramos(y); return r.find(t => t[0] <= cx + w * 0.04 && t[1] >= cx - w * 0.04) || null; };
  let cuello = y0 + (cadera - y0) * 0.35, ancho = 1e9;
  for(let y = Math.round(y0 + (cadera - y0) * 0.18); y < y0 + (cadera - y0) * 0.6; y++){ const t = centro(y); if(t && t[1] - t[0] < ancho){ ancho = t[1] - t[0]; cuello = y; } }
  const medio = centro(Math.round((cuello + cadera) / 2)) || [cx - w * 0.15, cx + w * 0.15];
  const hombroY = cuello + (cadera - cuello) * 0.12;
  const torsoI = medio[0], torsoD = medio[1];
  // Brazos: los puntos más alejados a cada lado por encima de la cadera
  let manoI = null, manoD = null;
  for(let y = y0; y < cadera - (cadera - cuello) * 0.15; y++) for(let x = x0; x <= x1; x++){
    if(!M[y * W + x]) continue;
    if(!manoI || x < manoI[0]) manoI = [x, y];
    if(!manoD || x > manoD[0]) manoD = [x, y];
  }
  // la mano es el centro de la zona del extremo (no su punta)
  const centrar = P0 => { if(!P0) return P0; const r = Math.max(4, h * 0.05); let sx = 0, sy = 0, n = 0;
    for(let y = Math.max(y0, Math.round(P0[1] - r)); y <= Math.min(y1, P0[1] + r); y++) for(let x = Math.max(x0, Math.round(P0[0] - r)); x <= Math.min(x1, P0[0] + r); x++)
      if(M[y * W + x] && (x - P0[0]) ** 2 + (y - P0[1]) ** 2 <= r * r){ sx += x; sy += y; n++; }
    return n ? [sx / n, sy / n] : P0; };
  manoI = centrar(manoI); manoD = centrar(manoD);
  const brazoI = manoI && manoI[0] < torsoI - w * 0.06, brazoD = manoD && manoD[0] > torsoD + w * 0.06;
  const hI = [Math.max(torsoI, cx - (torsoD - torsoI) * 0.45), hombroY], hD = [Math.min(torsoD, cx + (torsoD - torsoI) * 0.45), hombroY];
  const mid = (A, B, k) => [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k];
  const caderaI = [cxI, cadera], caderaD = [cxD, cadera], C = [cx, cadera];
  const rodI = mid(caderaI, pieI, 0.5), rodD = mid(caderaD, pieD, 0.5);
  // huesos: [inicio, fin, padre]
  const B = [];
  const hueso = (n, A, Bp, padre) => { B.push({n, a: A, b: Bp, p: padre}); return B.length - 1; };
  const raiz = hueso('raiz', C, [cx, cuello], -1);
  const cabeza = hueso('cabeza', [cx, cuello], [cx, y0], raiz);
  const musloI = hueso('musloI', caderaI, rodI, -2), musloD = hueso('musloD', caderaD, rodD, -2);
  hueso('pantorrillaI', rodI, pieI, musloI); hueso('pantorrillaD', rodD, pieD, musloD);
  if(brazoI){ const c0 = hueso('brazoI', hI, mid(hI, manoI, 0.5), raiz); hueso('antebrazoI', mid(hI, manoI, 0.5), manoI, c0); }
  if(brazoD){ const c0 = hueso('brazoD', hD, mid(hD, manoD, 0.5), raiz); hueso('antebrazoD', mid(hD, manoD, 0.5), manoD, c0); }
  const filas = []; for(let y = y0; y <= y1; y++) filas[y] = centro(y) || (y > y0 ? filas[y - 1] : null);
  const reales = filas.slice();
  // la cabeza (con el pelo) es todo lo que cae dentro de su anchura, aunque esté suelto
  let cab = 0; for(let y = y0; y < cuello; y++){ const t = filas[y]; if(t) cab = Math.max(cab, (t[1] - t[0]) / 2); }
  for(let y = y0; y < cuello; y++) filas[y] = [cx - cab * 1.25, cx + cab * 1.25];
  // Malla: triángulos pequeños sobre el dibujo, cada vértice atado a sus huesos más cercanos
  const paso = Math.max(5, Math.round(Math.max(W, H) / 34)), gx = Math.ceil(W / paso), gy = Math.ceil(H / paso);
  const verts = [], idx = new Map(), tris = [];
  const cerca = dilatar(M, W, H, Math.round(paso * 0.6)); // trocitos pegados al cuerpo (una mano suelta) van con él
  const dSeg = (px, py, A, Bp) => { const vx = Bp[0] - A[0], vy = Bp[1] - A[1], l = vx * vx + vy * vy || 1; let t = ((px - A[0]) * vx + (py - A[1]) * vy) / l; t = Math.max(0, Math.min(1, t)); const dx = A[0] + vx * t - px, dy = A[1] + vy * t - py; return Math.sqrt(dx * dx + dy * dy); };
  const vert = (i, j, suelto) => {
    const key = (j * (gx + 1) + i) * 2 + (suelto ? 1 : 0); if(idx.has(key)) return idx.get(key);
    const x = Math.min(W, i * paso), y = Math.min(H, j * paso); let w2;
    if(suelto) w2 = [[raiz, 1]];
    else {
      // las piernas no tiran de lo que está por encima de la cadera, ni los brazos de lo que está en la otra mitad
      const yy = Math.max(y0, Math.min(y1, Math.round(y))), t = filas[yy];
      const real = reales[yy], enCuerpo = real && x >= real[0] - paso * 0.5 && x <= real[1] + paso * 0.5;
      const dBrazo = Math.min(1e6, ...B.filter(b => /brazo/.test(b.n) && (x < cx ? /I$/.test(b.n) : /D$/.test(b.n))).map(b => dSeg(x, y, b.a, b.b)));
      const central = t && x >= t[0] - paso * 0.5 && x <= t[1] + paso * 0.5 && (enCuerpo || dBrazo > paso * 2.4);
      const vale = b => y > cadera - paso ? !/brazo|cabeza/.test(b.n)
        : central ? (b.n === 'raiz' || b.n === 'cabeza')
        : (b.n === 'raiz' || (x < cx ? /brazoI$/.test(b.n) : /brazoD$/.test(b.n)));
      const c2 = B.map((b, k) => { let d = dSeg(x, y, b.a, b.b); if(!vale(b)) d = 1e6;
        if(/muslo|pantorrilla/.test(b.n) && y < cadera - paso) d *= 4;
        if(/I$/.test(b.n) && /muslo|pantorrilla/.test(b.n) && x > cx + paso) d *= 3;
        if(/D$/.test(b.n) && /muslo|pantorrilla/.test(b.n) && x < cx - paso) d *= 3;
        return [k, d]; }).sort((u, v) => u[1] - v[1]).slice(0, 2);
      const ws = c2.map(([k, d]) => [k, 1 / Math.pow(d + paso * 0.6, 4)]); const s0 = ws.reduce((q, r) => q + r[1], 0);
      w2 = ws.map(([k, v]) => [k, v / s0]);
    }
    verts.push({x, y, w: w2}); idx.set(key, verts.length - 1); return verts.length - 1;
  };
  for(let j = 0; j < gy; j++) for(let i = 0; i < gx; i++){
    let n = 0, prin = 0;
    for(let yy = j * paso; yy < Math.min(H, (j + 1) * paso); yy += 2) for(let xx = i * paso; xx < Math.min(W, (i + 1) * paso); xx += 2){ const q = yy * W + xx; if(on[q]){ n++; if(cerca[q]) prin++; } }
    if(!n) continue; const suelto = prin * 2 < n;
    const v00 = vert(i, j, suelto), v10 = vert(i + 1, j, suelto), v01 = vert(i, j + 1, suelto), v11 = vert(i + 1, j + 1, suelto);
    tris.push([v00, v10, v11], [v00, v11, v01]);
  }
  return {B, verts, tris, alto: h, pies, arriba: {I: !!(brazoI && manoI[1] < hI[1] - h * 0.05), D: !!(brazoD && manoD[1] < hD[1] - h * 0.05)}};
}
/* Postura de carrera, salto o celebración: ángulos de cada hueso (en radianes, respecto al dibujo) */
function postura(modo, t){
  const P2 = postura2(modo, t); if(P2) return P2;
  const P = {}; const f = t * Math.PI * 2 * 2.1;
  if(modo === 'corre'){
    const s = Math.sin(f), c = Math.cos(f);
    P.musloI = -0.55 * s; P.musloD = 0.55 * s;
    P.pantorrillaI = 1.25 * Math.pow(Math.max(0, c), 1.4) + 0.12; P.pantorrillaD = 1.25 * Math.pow(Math.max(0, -c), 1.4) + 0.12;
    P.brazoI = 0.55 * s; P.brazoD = -0.55 * s; P.antebrazoI = -0.35 - 0.2 * c; P.antebrazoD = -0.35 + 0.2 * c;
    P.raiz = 0.13; P.cabeza = -0.08 + 0.04 * Math.sin(2 * f); P.bote = Math.abs(c);
  } else if(modo === 'salto'){
    P.musloI = -0.9; P.musloD = -0.55; P.pantorrillaI = 1.6; P.pantorrillaD = 1.3;
    P.brazoI = -0.5; P.brazoD = 0.5; P.antebrazoI = -0.2; P.antebrazoD = 0.2; P.raiz = 0.05; P.cabeza = -0.1; P.bote = 0;
  } else if(modo === 'fiesta'){
    const s = Math.sin(t * 10);
    P.brazoI = -0.35 + 0.35 * s; P.brazoD = 0.35 - 0.35 * s; P.antebrazoI = -0.3 * s; P.antebrazoD = 0.3 * s;
    P.musloI = -0.15 * Math.max(0, s); P.musloD = 0.15 * Math.max(0, -s); P.pantorrillaI = 0.3 * Math.max(0, s); P.pantorrillaD = 0.3 * Math.max(0, -s);
    P.raiz = 0.04 * s; P.cabeza = 0.1 * Math.sin(t * 5); P.bote = 0;
  } else { P.raiz = 0.03 * Math.sin(t * 3); P.cabeza = 0.05 * Math.sin(t * 2.3); P.brazoI = 0.08 * Math.sin(t * 3); P.brazoD = -0.08 * Math.sin(t * 3); P.bote = 0; }
  return P;
}
const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
const rotEn = (x, y, ang) => { const c = Math.cos(ang), s = Math.sin(ang); return [c, s, -s, c, x - c * x + s * y, y - s * x - c * y]; };
function pintarMalla(g, p, R, P){
  // transformaciones de cada hueso (girando sobre su articulación, después de su padre)
  // brazos levantados: se mueven hacia fuera para no taparse la cara
  P = Object.assign({}, P);
  if(R.arriba.I){ P.brazoI = -Math.abs(P.brazoI || 0) * 0.8; P.antebrazoI = -Math.abs(P.antebrazoI || 0) * 0.4; }
  if(R.arriba.D){ P.brazoD = Math.abs(P.brazoD || 0) * 0.8; P.antebrazoD = Math.abs(P.antebrazoD || 0) * 0.4; }
  const G = R.B.map(() => null);
  for(let k = 0; k < R.B.length; k++){
    const b = R.B[k], local = rotEn(b.a[0], b.a[1], P[b.n] || 0);
    G[k] = b.p === -1 ? local : b.p === -2 ? local : mul(G[b.p], local);
    if(b.p === -2) G[k] = local; // piernas: cuelgan de la cadera, no se inclinan con el cuerpo
  }
  const V = R.verts.map(v => { let x = 0, y = 0; for(const [k, w] of v.w){ const m = G[k]; x += w * (m[0] * v.x + m[2] * v.y + m[4]); y += w * (m[1] * v.x + m[3] * v.y + m[5]); } return [x, y]; });
  for(const [i, j, k] of R.tris){
    const s0 = R.verts[i], s1 = R.verts[j], s2 = R.verts[k], d0 = V[i], d1 = V[j], d2 = V[k];
    // afín de origen -> destino
    const sx1 = s1.x - s0.x, sy1 = s1.y - s0.y, sx2 = s2.x - s0.x, sy2 = s2.y - s0.y, det = sx1 * sy2 - sx2 * sy1; if(!det) continue;
    const dx1 = d1[0] - d0[0], dy1 = d1[1] - d0[1], dx2 = d2[0] - d0[0], dy2 = d2[1] - d0[1];
    const A = (dx1 * sy2 - dx2 * sy1) / det, Bq = (dy1 * sy2 - dy2 * sy1) / det, Cq = (dx2 * sx1 - dx1 * sx2) / det, D = (dy2 * sx1 - dy1 * sx2) / det;
    const E = d0[0] - A * s0.x - Cq * s0.y, F = d0[1] - Bq * s0.x - D * s0.y;
    const cxm = (d0[0] + d1[0] + d2[0]) / 3, cym = (d0[1] + d1[1] + d2[1]) / 3, ex = q => [q[0] + (q[0] - cxm) * 0.06 + Math.sign(q[0] - cxm) * 0.6, q[1] + (q[1] - cym) * 0.06 + Math.sign(q[1] - cym) * 0.6];
    const e0 = ex(d0), e1 = ex(d1), e2 = ex(d2);
    g.save(); g.beginPath(); g.moveTo(e0[0], e0[1]); g.lineTo(e1[0], e1[1]); g.lineTo(e2[0], e2[1]); g.closePath(); g.clip();
    g.transform(A, Bq, Cq, D, E, F);
    const bx = Math.max(0, Math.min(s0.x, s1.x, s2.x) - 2), by = Math.max(0, Math.min(s0.y, s1.y, s2.y) - 2);
    const bw = Math.min(p.width, Math.max(s0.x, s1.x, s2.x) + 2) - bx, bh = Math.min(p.height, Math.max(s0.y, s1.y, s2.y) + 2) - by;
    if(bw > 0 && bh > 0) g.drawImage(p, bx, by, bw, bh, bx, by, bw, bh);
    g.restore();
  }
}

/* ---------- mundos: fondo + movimiento + partículas, elegidos por la IA o por el niño ---------- */
const FONDOS = ['pista', 'nieve', 'agua', 'playa', 'cielo', 'espacio', 'campo', 'bosque', 'ciudad', 'fiesta', 'noche'];
const MOVS = ['corre', 'desliza', 'nada', 'vuela', 'rueda', 'salta', 'galopa', 'baila', 'flota'];
const PARTS = ['ninguna', 'nieve', 'burbujas', 'estrellas', 'hojas', 'lluvia', 'confeti', 'notas'];
const MUNDOS = { // botones «¿Qué hace?»
  futbol: {t: 'Fútbol', fondo: 'pista', mov: 'corre', part: 'ninguna', rotulo: '¡TOMA!', balon: true},
  esqui: {t: 'Esquiar', fondo: 'nieve', mov: 'desliza', part: 'nieve', rotulo: '¡ZAS!'},
  nadar: {t: 'Nadar', fondo: 'agua', mov: 'nada', part: 'burbujas', rotulo: '¡CHOF!'},
  volar: {t: 'Volar', fondo: 'cielo', mov: 'vuela', part: 'ninguna', rotulo: '¡FIUUU!'},
  rueda: {t: 'Bici, coche…', fondo: 'ciudad', mov: 'rueda', part: 'ninguna', rotulo: '¡BRUM!'},
  bailar: {t: 'Bailar', fondo: 'fiesta', mov: 'baila', part: 'notas', rotulo: '¡YEAH!'},
  animal: {t: 'Animal', fondo: 'campo', mov: 'galopa', part: 'hojas', rotulo: '¡GUAU!'},
  espacio: {t: 'Espacio', fondo: 'espacio', mov: 'flota', part: 'estrellas', rotulo: '¡WOW!'},
  playa: {t: 'Playa', fondo: 'playa', mov: 'salta', part: 'ninguna', rotulo: '¡YUJU!'},
  saltar: {t: 'Otra cosa', fondo: 'campo', mov: 'salta', part: 'ninguna', rotulo: '¡HOLA!'}
};
function mundoValido(m){
  m = Object.assign({fondo: 'pista', mov: 'corre', part: 'ninguna', rotulo: '', balon: false}, m && m.fondo ? m : MUNDOS.futbol);
  if(!FONDOS.includes(m.fondo)) m.fondo = 'campo';
  if(!MOVS.includes(m.mov)) m.mov = 'salta';
  if(!PARTS.includes(m.part)) m.part = 'ninguna';
  m.rotulo = String(m.rotulo || '').slice(0, 12).toUpperCase();
  m.balon = !!m.balon && m.fondo === 'pista';
  m.que = String(m.que || '').slice(0, 60);
  const caja = b => Array.isArray(b) && b.length === 4 && b.every(v => typeof v === 'number' && isFinite(v)) ? b.map(v => Math.round(Math.max(0, Math.min(1000, v)))) : null;
  m.tipo = m.tipo === 'paisaje' ? 'paisaje' : 'figura'; m.contexto = m.contexto === true; m.caja = caja(m.caja); m.papel = caja(m.papel);
  m.hoja = m.hoja === true; m.fondoNuevo = m.fondoNuevo === true;
  return m;
}
const PROMPT_MUNDO = `Eres el motor de una app que da vida a dibujos de niños de un club de fútbol sala. Mira la imagen (puede ser una foto del papel encima de una mesa) y decide qué hay dibujado y cómo debe cobrar vida.
Responde SOLO con un objeto JSON, sin texto alrededor:
{"que":"frase corta en español de lo que ves, máximo 6 palabras","tipo":"figura|paisaje","caja":[ymin,xmin,ymax,xmax],"contexto":true|false,"papel":[ymin,xmin,ymax,xmax],"fondo":"uno de ${FONDOS.join('|')}","mov":"uno de ${MOVS.join('|')}","part":"uno de ${PARTS.join('|')}","rotulo":"onomatopeya corta en mayúsculas con signos de exclamación, máximo 10 letras"}
Coordenadas: enteros de 0 a 1000 sobre la imagen entera (0,0 arriba a la izquierda).
- tipo: "figura" si hay un protagonista que se pueda mover (persona, animal, vehículo, pelota, monstruo…); "paisaje" si solo hay casas, paisaje, flores, objetos quietos o letras.
- caja: rectángulo ajustado SOLO al protagonista (con lo que lleva: esquís, balón, bici…). Si hay varios personajes juntos, el principal o el grupo si se tocan. Si es paisaje, [0,0,0,0].
- contexto: true si alrededor del protagonista el niño dibujó un fondo o escena (cielo, suelo, hierba, mar, montañas, sol, casa, árboles, portería…); false si el protagonista está solo en el papel en blanco (una raya de suelo no cuenta).
- papel: rectángulo de la hoja de papel dentro de la foto; si es un escaneo o la hoja ocupa toda la imagen, [0,0,1000,1000].
Guía del mundo: fútbol o jugador -> pista+corre; esquí o trineo -> nieve+desliza; nadar, barco, pez -> agua+nada; avión, pájaro, superhéroe, cohete -> cielo o espacio + vuela; coche, bici, moto, tren, patinete -> ciudad o campo + rueda; perro, gato, caballo u otro animal de patas -> campo + galopa; baile, música, cumpleaños -> fiesta + baila; astronauta, planeta -> espacio + flota; playa, castillo de arena -> playa + salta; paisaje de nieve -> part nieve; noche o estrellas -> part estrellas; otoño o árboles -> part hojas. Si no está claro, campo + salta.`;
function postura2(modo, t){
  if(modo === 'desliza') return {musloI: -0.45, musloD: -0.35, pantorrillaI: 0.8, pantorrillaD: 0.7, brazoI: -0.5 + 0.1 * Math.sin(t * 3), brazoD: -0.4 + 0.1 * Math.sin(t * 3), antebrazoI: -0.3, antebrazoD: -0.3, raiz: 0.22, cabeza: -0.12, bote: 0};
  if(modo === 'nada'){ const f = t * 5; return {brazoI: -1.6 * Math.sin(f), brazoD: 1.6 * Math.sin(f), antebrazoI: -0.3, antebrazoD: 0.3, musloI: 0.3 * Math.sin(f * 2), musloD: -0.3 * Math.sin(f * 2), pantorrillaI: 0.2, pantorrillaD: 0.2, raiz: 0, cabeza: 0.15 * Math.sin(f), bote: 0}; }
  if(modo === 'vuela') return {brazoI: -0.6, brazoD: 0.6, antebrazoI: -0.2, antebrazoD: 0.2, musloI: 0.15 * Math.sin(t * 8), musloD: -0.15 * Math.sin(t * 8), pantorrillaI: 0.25, pantorrillaD: 0.25, raiz: 0.05, cabeza: -0.1, bote: 0};
  if(modo === 'baila'){ const s = Math.sin(t * 7), c = Math.cos(t * 7); return {brazoI: -0.7 * Math.max(0, s), brazoD: 0.7 * Math.max(0, -s), antebrazoI: -0.5 * c, antebrazoD: 0.5 * c, musloI: -0.35 * Math.max(0, s), musloD: 0.35 * Math.max(0, -s), pantorrillaI: 0.6 * Math.max(0, s), pantorrillaD: 0.6 * Math.max(0, -s), raiz: 0.12 * s, cabeza: -0.15 * s, bote: Math.abs(c) * 0.6}; }
  if(modo === 'rigido') return {bote: 0};
  return null;
}

/* ---------- el protagonista y su contexto ----------
   La IA dice dónde está el protagonista (caja) y si el crío dibujó un fondo (contexto).
   - figura sin fondo  -> se recorta y vive en un mundo nuevo
   - figura con fondo  -> el fondo del crío se redibuja más bonito y la figura se anima encima
   - sin figura        -> el dibujo entero se redibuja y se colorea */
const caja1000 = (b, W, H) => { // [ymin, xmin, ymax, xmax] de 0 a 1000 -> píxeles
  if(!Array.isArray(b) || b.length !== 4 || b.some(v => typeof v !== 'number' || !isFinite(v))) return null;
  const [y0, x0, y1, x1] = b.map(v => Math.max(0, Math.min(1000, v)) / 1000);
  if(x1 - x0 < 0.03 || y1 - y0 < 0.03) return null;
  return {x: x0 * W, y: y0 * H, w: (x1 - x0) * W, h: (y1 - y0) * H};
};
function zona(src, r, mg){
  const ex = r.w * (mg || 0), ey = r.h * (mg || 0);
  const x = Math.max(0, r.x - ex), y = Math.max(0, r.y - ey), x1 = Math.min(src.width, r.x + r.w + ex), y1 = Math.min(src.height, r.y + r.h + ey);
  const c = mk(x1 - x, y1 - y); ctx(c).drawImage(src, x, y, x1 - x, y1 - y, 0, 0, c.width, c.height);
  c.zona = {x, y, w: x1 - x, h: y1 - y}; return c;
}
/* ia: {tipo, caja, papel, contexto} · opc: {hoja: dibujo entero, fondoNuevo: ignorar su fondo} */
function preparar(original, ia, opc){
  ia = ia || {}; opc = opc || {};
  const pz = caja1000(ia.papel, original.width, original.height);
  const conPapel = pz && pz.w * pz.h > original.width * original.height * 0.2 && pz.w * pz.h < original.width * original.height * 0.97;
  const hoja = conPapel ? zona(original, pz, 0) : original;
  const off = conPapel ? hoja.zona : {x: 0, y: 0};
  let fig = null, rel = null, blanca = null;
  if(!opc.hoja && ia.tipo !== 'paisaje'){
    const fz = caja1000(ia.caja, original.width, original.height);
    if(fz && ia.contexto === true){
      blanca = blanquear(hoja); const kb = blanca.width / hoja.width;
      const p = separarFigura(blanca, {x: (fz.x - off.x) * kb, y: (fz.y - off.y) * kb, w: fz.w * kb, h: fz.h * kb});
      if(p){ fig = p; rel = p.rel; }
    }
    if(fz && !fig){
      const c = zona(hoja, {x: fz.x - off.x, y: fz.y - off.y, w: fz.w, h: fz.h}, 0.06), p = recortar(c);
      if(!p.hoja) { fig = p; const z = c.zona; rel = {x: (z.x + p.rel.x * z.w) / hoja.width, y: (z.y + p.rel.y * z.h) / hoja.height, w: p.rel.w * z.w / hoja.width, h: p.rel.h * z.h / hoja.height}; }
    }
    if(!fig){ const p = recortar(hoja); if(!p.hoja){ fig = p; rel = p.rel; } }
  }
  const estilo = !fig ? 'paisaje' : (ia.contexto === true && !opc.fondoNuevo) ? 'contexto' : 'mundo';
  // la caja, ya respecto a la hoja, para guardarla con el dibujo
  let caja = null;
  if(rel) caja = [rel.y, rel.x, rel.y + rel.h, rel.x + rel.w].map(v => Math.round(Math.max(0, Math.min(1, v)) * 1000));
  return {fig, rel, hoja, estilo, caja, blanca};
}
/* Rellena los huecos (máscara = 1) con los colores de alrededor (empujar y tirar) */
function rellenar(d, hueco, W, H){
  const lv = []; let w = W, h = H;
  let c = new Float32Array(W * H * 3), a = new Float32Array(W * H);
  for(let i = 0; i < W * H; i++){ const k = hueco[i] ? 0 : 1; a[i] = k; c[i * 3] = d[i * 4] * k; c[i * 3 + 1] = d[i * 4 + 1] * k; c[i * 3 + 2] = d[i * 4 + 2] * k; }
  lv.push({w, h, c, a});
  while(w > 1 || h > 1){
    const w2 = Math.max(1, Math.ceil(w / 2)), h2 = Math.max(1, Math.ceil(h / 2)), c2 = new Float32Array(w2 * h2 * 3), a2 = new Float32Array(w2 * h2);
    for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const i = y * w + x, j = (y >> 1) * w2 + (x >> 1); a2[j] += a[i] / 4; c2[j * 3] += c[i * 3] / 4; c2[j * 3 + 1] += c[i * 3 + 1] / 4; c2[j * 3 + 2] += c[i * 3 + 2] / 4; }
    lv.push({w: w2, h: h2, c: c2, a: a2}); w = w2; h = h2; c = c2; a = a2;
  }
  for(let l = lv.length - 2; l >= 0; l--){
    const F = lv[l], G = lv[l + 1];
    for(let y = 0; y < F.h; y++) for(let x = 0; x < F.w; x++){
      const i = y * F.w + x; if(F.a[i] >= 0.999) continue;
      const gx = Math.min(G.w - 1, Math.max(0, (x - 0.5) / 2)), gy = Math.min(G.h - 1, Math.max(0, (y - 0.5) / 2));
      const x0 = gx | 0, y0 = gy | 0, x1 = Math.min(G.w - 1, x0 + 1), y1 = Math.min(G.h - 1, y0 + 1), ax = gx - x0, ay = gy - y0;
      let cr = 0, cg = 0, cb = 0, ca = 0;
      for(const [xx, yy, ww] of [[x0, y0, (1 - ax) * (1 - ay)], [x1, y0, ax * (1 - ay)], [x0, y1, (1 - ax) * ay], [x1, y1, ax * ay]]){
        const j = yy * G.w + xx; cr += G.c[j * 3] * ww; cg += G.c[j * 3 + 1] * ww; cb += G.c[j * 3 + 2] * ww; ca += G.a[j] * ww; }
      const f = (1 - F.a[i]) / Math.max(1e-4, ca);
      F.c[i * 3] += cr * f; F.c[i * 3 + 1] += cg * f; F.c[i * 3 + 2] += cb * f; F.a[i] = 1;
    }
  }
  const F = lv[0];
  for(let i = 0; i < W * H; i++) if(hueco[i]){ d[i * 4] = F.c[i * 3]; d[i * 4 + 1] = F.c[i * 3 + 1]; d[i * 4 + 2] = F.c[i * 3 + 2]; d[i * 4 + 3] = 255; }
}
function reducir(src, w, h){ let c = src; while(c.width / 2 >= w && c.height / 2 >= h){ const t = mk(c.width / 2, c.height / 2); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); c = t; } const t = mk(w, h); t.getContext('2d').drawImage(c, 0, 0, w, h); return t; }
/* Papel a blanco sin comerse las zonas grandes pintadas (para redibujar la hoja entera) */
function blanquear(src){
  const k = Math.min(1, 760 / Math.max(src.width, src.height)), W = Math.round(src.width * k), H = Math.round(src.height * k), N = W * H;
  const c = mk(W, H), g = ctx(c); g.drawImage(reducir(src, W, H), 0, 0);
  const id = g.getImageData(0, 0, W, H), d = id.data, L = new Float32Array(N), hist = new Uint32Array(256); let n = 0;
  for(let i = 0, p = 0; i < N; i++, p += 4){ L[i] = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]; if(Math.max(d[p], d[p + 1], d[p + 2]) - Math.min(d[p], d[p + 1], d[p + 2]) < 30){ hist[L[i] | 0]++; n++; } }
  let papel = 235; for(let v = 255, acc = 0; v >= 0; v--){ acc += hist[v]; if(acc > Math.max(1, n) * 0.15){ papel = Math.max(150, v); break; } }
  const cs = Math.max(16, Math.round(Math.max(W, H) / 20)), gw = Math.ceil(W / cs), gh = Math.ceil(H / cs), cel = new Float32Array(gw * gh);
  for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){ const j = ((y / cs) | 0) * gw + ((x / cs) | 0); if(L[y * W + x] > cel[j]) cel[j] = L[y * W + x]; }
  const mx = new Float32Array(gw * gh);
  for(let y = 0; y < gh; y++) for(let x = 0; x < gw; x++){ let m = 0; for(let yy = Math.max(0, y - 2); yy <= Math.min(gh - 1, y + 2); yy++) for(let xx = Math.max(0, x - 2); xx <= Math.min(gw - 1, x + 2); xx++) m = Math.max(m, cel[yy * gw + xx]); mx[y * gw + x] = Math.max(papel * 0.85, Math.min(255, m)); }
  for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){
    const fx = Math.min(gw - 1.001, Math.max(0, x / cs - 0.5)), fy = Math.min(gh - 1.001, Math.max(0, y / cs - 0.5)), x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0, x1 = Math.min(gw - 1, x0 + 1), y1 = Math.min(gh - 1, y0 + 1);
    const b = (mx[y0 * gw + x0] * (1 - ax) + mx[y0 * gw + x1] * ax) * (1 - ay) + (mx[y1 * gw + x0] * (1 - ax) + mx[y1 * gw + x1] * ax) * ay;
    const f = 255 / Math.max(120, b), p = (y * W + x) * 4;
    for(let q = 0; q < 3; q++) d[p + q] = Math.min(255, Math.max(0, (d[p + q] * f - 6) * 1.04));
  }
  g.putImageData(id, 0, 0); return c;
}
/* El protagonista dentro de una escena dibujada: lo que tiene los colores de alrededor de su caja es fondo */
function separarFigura(bl, z){
  const W0 = bl.width, H0 = bl.height, g0 = ctx(bl), D = g0.getImageData(0, 0, W0, H0).data;
  const Q = v => Math.min(11, (v / 23.3) | 0), bin = (r, g, b) => (Q(r) * 12 + Q(g)) * 12 + Q(b);
  const cuenta = new Uint32Array(1728); let n = 0;
  const e1 = Math.max(z.w, z.h) * 0.14, e0 = Math.max(z.w, z.h) * 0.03;
  for(let y = Math.max(0, z.y - e1) | 0; y < Math.min(H0, z.y + z.h + e1); y += 2) for(let x = Math.max(0, z.x - e1) | 0; x < Math.min(W0, z.x + z.w + e1); x += 2){
    if(x > z.x - e0 && x < z.x + z.w + e0 && y > z.y - e0 && y < z.y + z.h + e0) continue;
    const p = (y * W0 + x) * 4; cuenta[bin(D[p], D[p + 1], D[p + 2])]++; n++;
  }
  if(n < 50) return null;
  const fondo = new Uint8Array(1728);
  for(let i = 0; i < 1728; i++) if(cuenta[i] >= Math.max(3, n * 0.002)) fondo[i] = 1;
  const x0 = Math.max(0, Math.floor(z.x - e0)), y0 = Math.max(0, Math.floor(z.y - e0)), x1 = Math.min(W0, Math.ceil(z.x + z.w + e0)), y1 = Math.min(H0, Math.ceil(z.y + z.h + e0));
  const W = x1 - x0, H = y1 - y0, N = W * H; if(W < 8 || H < 8) return null;
  const sv = ctx(suave(zona(bl, {x: x0, y: y0, w: W, h: H}, 0), 2)).getImageData(0, 0, W, H).data;
  let fg = new Uint8Array(N);
  for(let i = 0; i < N; i++){
    const p = i * 4, r = sv[p], g = sv[p + 1], b = sv[p + 2], L = 0.299 * r + 0.587 * g + 0.114 * b, cr = Math.max(r, g, b) - Math.min(r, g, b);
    if(L < 110 && cr < 50){ fg[i] = 1; continue; }
    const qr = Q(r), qg = Q(g), qb = Q(b); let es = 0;
    for(let a = -1; a <= 1 && !es; a++) for(let bb = -1; bb <= 1 && !es; bb++) for(let cc = -1; cc <= 1 && !es; cc++){ const R = qr + a, G = qg + bb, B = qb + cc; if(R < 0 || G < 0 || B < 0 || R > 11 || G > 11 || B > 11) continue; if(fondo[(R * 12 + G) * 12 + B]) es = 1; }
    fg[i] = es ? 0 : 1;
  }
  // limpiar motas
  const r1 = Math.max(1, Math.round(Math.max(W, H) / 200));
  const inv = new Uint8Array(N); for(let i = 0; i < N; i++) inv[i] = fg[i] ? 0 : 1;
  const er = dilatar(inv, W, H, r1); for(let i = 0; i < N; i++) fg[i] = er[i] ? 0 : 1; fg = dilatar(fg, W, H, r1);
  // piezas: la mayor y las que están cerca; fuera lo que llega a los bordes como una banda
  const lab = new Int32Array(N).fill(-1), P = [], cola = new Int32Array(N), mb = Math.max(2, Math.round(Math.min(W, H) * 0.04));
  for(let s0 = 0; s0 < N; s0++){
    if(!fg[s0] || lab[s0] >= 0) continue;
    const id = P.length, q = {n: 0, borde: 0, x0: W, y0: H, x1: 0, y1: 0}; let qh = 0, qt = 0; cola[qt++] = s0; lab[s0] = id;
    while(qh < qt){ const i = cola[qh++], x = i % W, y = (i / W) | 0; q.n++;
      if(x < mb || y < mb || x >= W - mb || y >= H - mb) q.borde++;
      if(x < q.x0) q.x0 = x; if(x > q.x1) q.x1 = x; if(y < q.y0) q.y0 = y; if(y > q.y1) q.y1 = y;
      for(const j of [i - 1, i + 1, i - W, i + W]){ if(j < 0 || j >= N || lab[j] >= 0 || !fg[j]) continue; if(Math.abs((j % W) - x) > 1) continue; lab[j] = id; cola[qt++] = j; } }
    P.push(q);
  }
  const ok = P.map(q => q.borde < q.n * 0.3);
  let mayor = -1; P.forEach((q, i) => { if(ok[i] && (mayor < 0 || q.n > P[mayor].n)) mayor = i; });
  if(mayor < 0 || P[mayor].n < N * 0.02) return null;
  const M = P[mayor], ex = (M.x1 - M.x0) * 0.15, ey = (M.y1 - M.y0) * 0.15;
  const vale = P.map((q, i) => i === mayor || (ok[i] && q.n > M.n * 0.03 && q.x1 > M.x0 - ex && q.x0 < M.x1 + ex && q.y1 > M.y0 - ey && q.y0 < M.y1 + ey));
  const m = new Uint8Array(N); for(let i = 0; i < N; i++) m[i] = lab[i] >= 0 && vale[lab[i]] ? 1 : 0;
  // rellenar por dentro (la cara en blanco, huecos entre líneas)
  const r = Math.max(2, Math.round(Math.max(W, H) / 120)), gordo = dilatar(m, W, H, r), fuera = new Uint8Array(N); let qh = 0, qt = 0;
  const empuja = i => { if(!gordo[i] && !fuera[i]){ fuera[i] = 1; cola[qt++] = i; } };
  for(let x = 0; x < W; x++){ empuja(x); empuja((H - 1) * W + x); } for(let y = 0; y < H; y++){ empuja(y * W); empuja(y * W + W - 1); }
  while(qh < qt){ const i = cola[qh++], x = i % W; if(x > 0) empuja(i - 1); if(x < W - 1) empuja(i + 1); if(i >= W) empuja(i - W); if(i < N - W) empuja(i + W); }
  const cerca = dilatar(fuera, W, H, r + 1);
  const c = mk(W, H), g = ctx(c); g.drawImage(bl, x0, y0, W, H, 0, 0, W, H);
  const id = g.getImageData(0, 0, W, H), d = id.data; let bx0 = W, by0 = H, bx1 = 0, by1 = 0;
  for(let i = 0; i < N; i++){ const dentro = !fuera[i] && (m[i] || !cerca[i]); d[i * 4 + 3] = dentro ? 255 : 0; if(dentro){ const x = i % W, y = (i / W) | 0; if(x < bx0) bx0 = x; if(x > bx1) bx1 = x; if(y < by0) by0 = y; if(y > by1) by1 = y; } }
  g.putImageData(id, 0, 0);
  if(bx1 <= bx0 || by1 <= by0) return null;
  const mg = 4, out = mk(bx1 - bx0 + 1 + mg * 2, by1 - by0 + 1 + mg * 2); ctx(out).drawImage(c, bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1, mg, mg, bx1 - bx0 + 1, by1 - by0 + 1);
  out.hoja = false;
  out.rel = {x: (x0 + bx0 - mg) / W0, y: (y0 + by0 - mg) / H0, w: out.width / W0, h: out.height / H0};
  return out;
}
function suave(src, f){ const t = reducir(src, Math.max(1, Math.round(src.width / f)), Math.max(1, Math.round(src.height / f))); const o = mk(src.width, src.height), g = ctx(o); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, o.width, o.height); return o; }
/* Capas para redibujar: el trazo (perfilado), el color (más vivo y sin huecos de cera) y el resultado */
function hacerContexto(prep){
  const blanca = prep.blanca || blanquear(prep.hoja), W = blanca.width, H = blanca.height;
  const base = mk(W, H), gb = ctx(base); gb.drawImage(blanca, 0, 0);
  if(prep.fig && prep.estilo === 'contexto'){ // se quita la figura del fondo y se rellena el hueco
    const R = prep.rel, mc = mk(W, H), gm = ctx(mc);
    gm.drawImage(prep.fig, R.x * W, R.y * H, R.w * W, R.h * H);
    const md = gm.getImageData(0, 0, W, H).data, m = new Uint8Array(W * H);
    for(let i = 0; i < W * H; i++) m[i] = md[i * 4 + 3] > 20 ? 1 : 0;
    const hueco = dilatar(m, W, H, Math.max(3, Math.round(W / 110)));
    const id = gb.getImageData(0, 0, W, H); rellenar(id.data, hueco, W, H); gb.putImageData(id, 0, 0);
  }
  const d = gb.getImageData(0, 0, W, H).data, N = W * H;
  const sv = ctx(suave(base, 6)).getImageData(0, 0, W, H).data, sv2 = ctx(suave(base, 4)).getImageData(0, 0, W, H).data;
  const col = mk(W, H), lin = mk(W, H), gc = ctx(col), gl = ctx(lin);
  const ic = gc.createImageData(W, H), il = gl.createImageData(W, H), C = ic.data, Ld = il.data;
  const viva = (r, g, b, k) => { const m = (r + g + b) / 3; return [m + (r - m) * k, m + (g - m) * k, m + (b - m) * k]; };
  const lum = (a, i) => 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2];
  const lineaA = new Float32Array(N);
  for(let i = 0; i < N; i++){
    const p = i * 4, r = d[p], g = d[p + 1], b = d[p + 2];
    const cr = Math.max(r, g, b) - Math.min(r, g, b), crs = Math.max(sv[p], sv[p + 1], sv[p + 2]) - Math.min(sv[p], sv[p + 1], sv[p + 2]);
    const L = 0.299 * r + 0.587 * g + 0.114 * b;
    // color: lo suyo con más viveza y las zonas pintadas con cera, rellenas
    const w2 = Math.max(0, Math.min(1, (crs - 18) / 50)) * 0.5;
    const o1 = viva(r, g, b, 1.35), o2 = viva(sv[p], sv[p + 1], sv[p + 2], 1.55);
    for(let q = 0; q < 3; q++) C[p + q] = Math.max(0, Math.min(255, o1[q] * (1 - w2) + o2[q] * w2));
    C[p + 3] = 255;
    // trazo: lo oscuro y los bordes entre colores
    const x = i % W, y = (i / W) | 0;
    let e = 0;
    if(x > 2 && x < W - 3 && y > 2 && y < H - 3) e = Math.abs(lum(sv2, p + 12) - lum(sv2, p - 12)) + Math.abs(lum(sv2, p + W * 12) - lum(sv2, p - W * 12));
    const oscuro = Math.max(0, Math.min(1, (145 - L) / 75)) * (cr < 55 ? 1 : 0.12);
    const borde = Math.max(0, Math.min(1, (e - 40) / 60)) * 0.5;
    const a = Math.max(oscuro, borde); lineaA[i] = a;
    Ld[p] = 34; Ld[p + 1] = 28; Ld[p + 2] = 24; Ld[p + 3] = Math.round(a * 255);
  }
  gc.putImageData(ic, 0, 0); gl.putImageData(il, 0, 0);
  const fin = mk(W, H), gf = ctx(fin); gf.drawImage(col, 0, 0); gf.drawImage(lin, 0, 0);
  // pinceladas: el trazo se dibuja siguiendo cada línea; el color, a pasadas
  const s = Math.max(4, Math.round(W / 150)), gx = Math.ceil(W / s), gy = Math.ceil(H / s), on = new Uint8Array(gx * gy);
  for(let j = 0; j < gy; j++) for(let i = 0; i < gx; i++){ let mx = 0; for(let y = j * s; y < Math.min(H, j * s + s); y++) for(let x = i * s; x < Math.min(W, i * s + s); x++) if(lineaA[y * W + x] > mx) mx = lineaA[y * W + x]; if(mx > 0.3) on[j * gx + i] = 1; }
  const dL = [], visto = new Uint8Array(gx * gy);
  for(let k0 = 0; k0 < gx * gy; k0++){
    if(!on[k0] || visto[k0]) continue;
    const cola = [k0]; visto[k0] = 1;
    for(let q = 0; q < cola.length; q++){
      const k = cola[q], i = k % gx, j = (k / gx) | 0; dL.push({x: (i + 0.5) * s, y: (j + 0.5) * s, r: s * 1.7});
      for(let dy = -1; dy <= 1; dy++) for(let dx = -1; dx <= 1; dx++){ const ii = i + dx, jj = j + dy; if(ii < 0 || jj < 0 || ii >= gx || jj >= gy) continue; const kk = jj * gx + ii; if(on[kk] && !visto[kk]){ visto[kk] = 1; cola.push(kk); } }
    }
  }
  const s2 = Math.max(14, Math.round(W / 24)), dC = [];
  for(let j = 0, fila = 0; j * s2 < H; j++, fila++){
    const xs = []; for(let i = 0; i * s2 < W; i++) xs.push(i); if(fila % 2) xs.reverse();
    for(const i of xs){
      let pint = false, cs = [0, 0, 0], n = 0;
      for(let y = j * s2; y < Math.min(H, j * s2 + s2) && !pint; y += 3) for(let x = i * s2; x < Math.min(W, i * s2 + s2); x += 3){ const p = (y * W + x) * 4; const L = (C[p] + C[p + 1] + C[p + 2]) / 3, cr = Math.max(C[p], C[p + 1], C[p + 2]) - Math.min(C[p], C[p + 1], C[p + 2]); if(L < 236 || cr > 22){ pint = true; cs = [C[p], C[p + 1], C[p + 2]]; break; } }
      if(pint) dC.push({x: (i + 0.5) * s2, y: (j + 0.5) * s2, r: s2 * 0.95, c: `rgb(${cs.map(v => v | 0).join(',')})`});
    }
  }
  // encuadre dentro del vídeo y marco difuminado
  const aw = VW - 40, ah = VH - 130, k = Math.min(aw / W, ah / H), F = {w: W * k, h: H * k}; F.x = (VW - F.w) / 2; F.y = 28 + (ah - F.h) / 2;
  const marco = mk(VW, VH), gk = marco.getContext('2d'); gk.fillStyle = '#EEE7D6'; gk.fillRect(0, 0, VW, VH);
  const tiny = reducir(fin, Math.max(1, Math.round(W / 14)), Math.max(1, Math.round(H / 14)));
  const kc = Math.max(VW / W, VH / H); gk.globalAlpha = 0.55; gk.imageSmoothingQuality = 'high'; gk.drawImage(tiny, (VW - W * kc) / 2, (VH - H * kc) / 2, W * kc, H * kc); gk.globalAlpha = 1;
  return {W, H, blanca, base, color: col, lineas: lin, final: fin, dL, dC, mL: mk(W, H), mC: mk(W, H), tmp: mk(W, H), nL: 0, nC: 0, fit: F, marco, estilo: prep.estilo};
}

/* ---------- la escena ---------- */
const VW = 720, VH = 960, DUR = 11;
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const outBack = t => { t = Math.min(1, Math.max(0, t)); const s = 1.7; return 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2); };
const lerp = (a, b, t) => a + (b - a) * t;
function rnd(seed){ let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

class Escena{
  constructor(canvas, pegatina, opc){
    this.cv = canvas; this.cv.width = VW; this.cv.height = VH; this.g = canvas.getContext('2d');
    this.opc = opc || {}; this.t0 = 0; this.raf = 0; this.parado = true;
    this.escudo = null;
    if(this.opc.escudo){ const im = new Image(); im.onload = () => { this.escudo = im; if(this.parado) this.pintar(this.ult || 0); }; im.src = this.opc.escudo; }
    const r = rnd(9);
    this.confeti = Array.from({length: 70}, () => ({x: r() * VW, v: 140 + r() * 220, d: r() * 0.6, a: r() * 6, s: 7 + r() * 9, c: ['#161412', '#F8F3E8', '#C9B98F', '#161412', '#E4572E'][(r() * 5) | 0]}));
    this.gente = Array.from({length: 26}, (_, i) => ({x: 18 + i * 28 + r() * 8, y: r() * 22, h: 26 + r() * 10, c: r()}));
    this.mundo = mundoValido(this.opc.mundo);
    this.ponerDibujo(pegatina, this.opc.prep);
  }
  /* prep (de preparar): si trae fondo propio o no hay figura, se redibuja el dibujo del crío */
  ponerDibujo(p, prep){
    this.cx = null; this.rel = null;
    if(prep && prep.estilo !== 'mundo'){ this.cx = hacerContexto(prep); this.rel = prep.rel; p = prep.fig; }
    else if(prep) p = prep.fig || p;
    this.p = p || null; this.rig = null;
    if(p && !p.hoja){ try{ this.rig = esqueleto(p); }catch(e){ this.rig = null; } }
    if(p && this.cx){
      const F = this.cx.fit, R = this.rel; this.pw = R.w * F.w; this.k = this.pw / p.width; this.ph = p.height * this.k;
      this.casa = {x: F.x + (R.x + R.w / 2) * F.w, y: F.y + (R.y + R.h) * F.h};
    } else if(p){ const k = Math.min(360 / p.width, 450 / p.height); this.k = k; this.pw = p.width * k; this.ph = p.height * k; }
    if(this.parado) this.pintar(this.ult || 0);
  }
  play(){ if(!this.parado) return; this.parado = false; const ini = performance.now() - (this.ult || 0) * 1000; const f = now => { if(this.parado) return; const t = ((now - ini) / 1000) % DUR; this.ult = t; this.pintar(t); this.raf = requestAnimationFrame(f); }; this.raf = requestAnimationFrame(f); }
  stop(){ this.parado = true; cancelAnimationFrame(this.raf); }
  reiniciar(t){ this.stop(); this.ult = t || 0; this.play(); }
  /* t en segundos dentro del bucle */
  pintar(t){
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, VW, VH);
    if(t < 2.6){ if(this.cx) this.neveraCtx(t); else this.nevera(t); }
    else if(this.cx) this.escenaCtx(t); else this.escena(t);
    // fundido entre escenas y al cerrar el bucle
    const fl = Math.max(0, 1 - Math.abs(t - 2.6) / 0.22);
    if(fl > 0){ g.fillStyle = `rgba(255,252,245,${fl})`; g.fillRect(0, 0, VW, VH); }
    const fin = t > DUR - 0.35 ? (t - (DUR - 0.35)) / 0.35 : t < 0.25 ? 1 - t / 0.25 : 0;
    if(fin > 0){ g.fillStyle = `rgba(238,231,214,${fin})`; g.fillRect(0, 0, VW, VH); }
  }
  puerta(){
    const g = this.g;
    const gr = g.createLinearGradient(0, 0, VW, VH); gr.addColorStop(0, '#F4F2EE'); gr.addColorStop(1, '#D9D6CF'); g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
    g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(VW - 70, 0, 70, VH);
    g.fillStyle = '#B9B5AC'; this.rr(VW - 52, 300, 14, 360, 7); g.fill();
    // imanes de colores
    this.iman(110, 150, '#E4572E'); this.iman(600, 820, '#2E86AB');
  }
  nevera(t){
    const g = this.g; this.puerta();
    // la hoja con el dibujo
    const sacude = t > 0.9 && t < 1.8 ? Math.sin(t * 60) * 4 * ease((t - 0.9) / 0.3) : 0;
    const despega = ease((t - 1.75) / 0.6);
    const hw = this.pw * 1.25 + 40, hh = this.ph * 1.15 + 50, cx = VW / 2 - 20, cy = VH / 2 + 10;
    g.save(); g.translate(cx + sacude, cy); g.rotate(-0.05 + sacude * 0.004);
    g.shadowColor = 'rgba(0,0,0,.18)'; g.shadowBlur = 18; g.shadowOffsetY = 8;
    g.fillStyle = '#FFFEFA'; g.fillRect(-hw / 2, -hh / 2, hw, hh); g.shadowColor = 'transparent';
    if(despega < 1){
      g.globalAlpha = 1 - despega * 0.85;
      g.drawImage(this.p, -this.pw / 2, -this.ph / 2 + 10, this.pw, this.ph);
      g.globalAlpha = 1;
    }
    g.restore();
    this.iman(cx - 10, cy - hh / 2 + 8, '#161412', true);
    if(despega > 0){ // el muñeco sale de la hoja
      const s = 1 + 0.35 * outBack(despega);
      g.save(); g.translate(cx, cy + 10 - 40 * despega); g.rotate(-0.05 * (1 - despega));
      g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 30 * despega; g.shadowOffsetY = 20 * despega;
      g.drawImage(this.p, -this.pw * s / 2, -this.ph * s / 2, this.pw * s, this.ph * s); g.restore();
    }
    if(t > 0.9 && t < 2.2) this.onoma(t < 1.75 ? '¿?' : '¡HOP!', VW - 170, 190, (t - 0.9) * 3);
  }
  /* La hoja entera en la nevera; si hay protagonista, se despega; si no, la hoja se acerca */
  neveraCtx(t){
    const g = this.g, X = this.cx; this.puerta();
    const sacude = t > 0.9 && t < 1.8 ? Math.sin(t * 60) * 4 * ease((t - 0.9) / 0.3) : 0, despega = this.p ? ease((t - 1.75) / 0.6) : 0;
    const k2 = Math.min(430 / X.W, 560 / X.H), sw = X.W * k2, sh = X.H * k2, cx = VW / 2 - 20, cy = VH / 2 + 10;
    const z = this.p ? 0 : ease((t - 1.9) / 0.7), F = X.fit;
    const w = lerp(sw, F.w, z), h = lerp(sh, F.h, z), x = lerp(cx - sw / 2, F.x, z) + sacude, y = lerp(cy - sh / 2, F.y, z);
    g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(-0.05 * (1 - z) + sacude * 0.004);
    g.shadowColor = 'rgba(0,0,0,.18)'; g.shadowBlur = 18; g.shadowOffsetY = 8;
    g.fillStyle = '#FFFEFA'; g.fillRect(-w / 2 - 18, -h / 2 - 18, w + 36, h + 36); g.shadowColor = 'transparent';
    g.drawImage(despega > 0 ? X.base : X.blanca, -w / 2, -h / 2, w, h); g.restore();
    if(z < 0.2) this.iman(cx - 10, y - 10, '#161412', true);
    if(despega > 0){
      const R = this.rel, fx = x + (R.x + R.w / 2) * w, fy = y + (R.y + R.h / 2) * h, fw = R.w * w, fh = R.h * h, s = 1 + 0.35 * outBack(despega);
      g.save(); g.translate(fx, fy - 40 * despega); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 30 * despega; g.shadowOffsetY = 20 * despega;
      g.drawImage(this.p, -fw * s / 2, -fh * s / 2, fw * s, fh * s); g.restore();
    }
    if(t > 0.9 && t < 2.2) this.onoma(t < 1.75 ? '¿?' : this.p ? '¡HOP!' : '¡ZAS!', VW - 170, 190, (t - 0.9) * 3);
  }
  /* El dibujo del crío se vuelve a dibujar: primero el trazo, luego el color, y al final queda perfilado */
  redibujo(t){
    const g = this.g, X = this.cx, F = X.fit;
    g.drawImage(X.marco, 0, 0);
    g.save(); g.shadowColor = 'rgba(0,0,0,.2)'; g.shadowBlur = 18; g.shadowOffsetY = 6; g.fillStyle = '#FFFEFA'; g.fillRect(F.x, F.y, F.w, F.h); g.restore();
    const pl = (t - 2.7) / 1.9, pc = (t - 4.0) / 2.3, af = ease((t - 6.3) / 0.35);
    if(af < 1){
      const fan = t < 4.0 ? 0.32 : 0.32 * (1 - Math.min(1, (t - 4.0) / 1.5));
      if(fan > 0){ g.globalAlpha = fan; g.drawImage(X.base, F.x, F.y, F.w, F.h); g.globalAlpha = 1; }
      this.capa(X.color, X.mC, X.dC, pc, 'nC');
      this.capa(X.lineas, X.mL, X.dL, pl, 'nL');
      const sx = F.w / X.W;
      if(pl > 0 && pl < 1 && X.dL.length){ const d = X.dL[Math.min(X.dL.length - 1, Math.floor(X.dL.length * pl))]; this.lapiz(F.x + d.x * sx, F.y + d.y * sx, '#F2C14E'); }
      else if(pc > 0 && pc < 1 && X.dC.length){ const d = X.dC[Math.min(X.dC.length - 1, Math.floor(X.dC.length * pc))]; this.lapiz(F.x + d.x * sx, F.y + d.y * sx, d.c, true); }
    }
    if(af > 0){ g.globalAlpha = af; g.drawImage(X.final, F.x, F.y, F.w, F.h); g.globalAlpha = 1; }
    if(t > 6.3 && t < 7.2){ // brillo que lo recorre
      const b = (t - 6.3) / 0.9, bx = F.x - 200 + (F.w + 400) * b;
      g.save(); g.beginPath(); g.rect(F.x, F.y, F.w, F.h); g.clip();
      const gr = g.createLinearGradient(bx - 120, F.y, bx + 120, F.y + 120); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(F.x, F.y, F.w, F.h); g.restore();
    }
    if(t > 6.4 && t < 8.2){ const r = rnd(5); for(let i = 0; i < 9; i++){ const x = F.x + r() * F.w, y = F.y + r() * F.h, f = Math.sin((t - 6.4 - r() * 0.8) * 4); if(f > 0) this.chispa(x, y, 6 + 10 * f); } }
  }
  capa(img, mask, dabs, p, key){
    const X = this.cx, F = X.fit, n = Math.floor(dabs.length * Math.max(0, Math.min(1, p)));
    if(n <= 0){ if(X[key]){ mask.getContext('2d').clearRect(0, 0, mask.width, mask.height); X[key] = 0; } return; }
    const mg = mask.getContext('2d');
    if(n < X[key]){ mg.clearRect(0, 0, mask.width, mask.height); X[key] = 0; }
    mg.fillStyle = '#000';
    for(let i = X[key]; i < n; i++){ const d = dabs[i]; mg.beginPath(); mg.arc(d.x, d.y, d.r, 0, Math.PI * 2); mg.fill(); }
    X[key] = n;
    const tg = X.tmp.getContext('2d'); tg.globalCompositeOperation = 'copy'; tg.drawImage(img, 0, 0);
    tg.globalCompositeOperation = 'destination-in'; tg.drawImage(mask, 0, 0); tg.globalCompositeOperation = 'source-over';
    this.g.drawImage(X.tmp, F.x, F.y, F.w, F.h);
  }
  lapiz(x, y, c, pincel){
    const g = this.g; g.save(); g.translate(x, y); g.rotate(-0.7);
    g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
    if(pincel){ g.fillStyle = '#8B5A2B'; g.fillRect(-5, -150, 10, 110); g.fillStyle = '#C9C9C9'; g.fillRect(-7, -44, 14, 18); g.fillStyle = c; g.beginPath(); g.moveTo(-8, -26); g.quadraticCurveTo(-9, -6, 0, 0); g.quadraticCurveTo(9, -6, 8, -26); g.fill(); }
    else { g.fillStyle = c; g.fillRect(-9, -150, 18, 118); g.fillStyle = '#F1D7B0'; g.beginPath(); g.moveTo(-9, -32); g.lineTo(9, -32); g.lineTo(0, 0); g.fill(); g.fillStyle = '#2A221C'; g.beginPath(); g.moveTo(-3, -9); g.lineTo(3, -9); g.lineTo(0, 0); g.fill(); g.fillStyle = '#E98A8A'; g.fillRect(-9, -162, 18, 14); }
    g.restore();
  }
  chispa(x, y, s){ const g = this.g; g.save(); g.translate(x, y); g.fillStyle = 'rgba(255,250,220,.95)'; g.beginPath(); for(let k = 0; k < 8; k++){ const r = k % 2 ? s * 0.22 : s, a = k * Math.PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); g.restore(); }
  /* Encima de su propio fondo, el protagonista se mueve alrededor de donde lo dibujó */
  trayCtx(t){
    const m = this.mundo, hx = this.casa.x, hy = this.casa.y, A = Math.min(150, VW * 0.2);
    const r = {x: hx, y: hy, dir: 1, modo: 'quieto', squash: 0, rot: 0, giro: 0};
    if(t < 3.2) return r;
    if(t >= 7.6){ const b = t - 7.6; r.modo = 'fiesta'; r.y = hy - Math.abs(Math.sin(b * 5.2)) * 36; return r; }
    const tt = t - 3.2, env = Math.sin(Math.PI * Math.min(1, tt / 4.4)), lado = w => Math.cos(tt * w) >= 0 ? 1 : -1;
    switch(m.mov){
      case 'corre': r.x = hx + Math.sin(tt * 1.4) * A * env; r.dir = lado(1.4); r.modo = 'corre'; break;
      case 'desliza': { const dd = Math.sin(tt * 1.1) * A * env; r.x = hx + dd; r.y = hy + dd * 0.3; r.dir = lado(1.1); r.rot = 0.2 * r.dir; r.modo = 'desliza'; break; }
      case 'nada': r.x = hx + Math.sin(tt * 1.2) * A * env; r.y = hy + Math.sin(tt * 4) * 8; r.dir = lado(1.2); r.modo = 'nada'; break;
      case 'vuela': case 'flota': r.x = hx + Math.sin(tt * 1.3) * A * env; r.y = hy - (70 + Math.sin(tt * 2.6) * 30) * env; r.rot = Math.cos(tt * 1.3) * 0.15; r.dir = lado(1.3); r.modo = m.mov === 'vuela' ? 'vuela' : 'quieto'; break;
      case 'rueda': r.x = hx + Math.sin(tt * 1.2) * A * env; r.y = hy - Math.abs(Math.sin(tt * 9)) * 5; r.dir = lado(1.2); r.modo = 'rigido'; break;
      case 'baila': r.x = hx + Math.sin(tt * 2.2) * 40 * env; r.y = hy - Math.abs(Math.sin(tt * 7)) * 18; r.modo = 'baila'; break;
      default: { const ga = m.mov === 'galopa', f = (tt * (ga ? 2.4 : 1.6)) % 1; r.x = hx + Math.sin(tt * 0.9) * A * env; r.y = hy - Math.sin(f * Math.PI) * (ga ? 40 : 90) * env; r.dir = lado(0.9); r.modo = ga ? 'rigido' : 'salto'; }
    }
    r.x = Math.max(this.pw / 2, Math.min(VW - this.pw / 2, r.x));
    return r;
  }
  escenaCtx(t){
    const g = this.g, m = this.mundo;
    this.redibujo(t);
    this.particulas(t);
    let r = null;
    if(this.p){ r = this.trayCtx(t); this.muneco(r.x, r.y, t, {dir: r.dir, modo: r.modo, squash: r.squash, giro: r.giro, rot: r.rot}); }
    if(t > 5.3 && t < 6.3 && m.rotulo) this.onoma(m.rotulo, VW - 170, 300, (t - 5.3) * 3);
    if(t >= 8.0){ if(r) this.carnet(r.x, r.y - this.ph - 30, t - 8.0); else this.carnet(VW / 2, 700, t - 8.0); }
    if(t >= 8.3) this.confetis(t - 8.3);
    g.font = '600 30px Oswald, "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.lineWidth = 6; g.strokeStyle = 'rgba(255,252,245,.9)'; g.strokeText('#EuSonDeAQuinta', VW / 2, VH - 34);
    g.fillStyle = 'rgba(22,20,18,.9)'; g.fillText('#EuSonDeAQuinta', VW / 2, VH - 34);
  }
  iman(x, y, c, escudo){
    const g = this.g; g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
    g.fillStyle = c; g.beginPath(); g.arc(x, y, 22, 0, Math.PI * 2); g.fill(); g.restore();
    if(escudo && this.escudo){ g.save(); g.beginPath(); g.arc(x, y, 18, 0, Math.PI * 2); g.clip(); g.drawImage(this.escudo, x - 18, y - 18, 36, 36); g.restore(); }
    else { g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x - 6, y - 7, 6, 0, Math.PI * 2); g.fill(); }
  }
  onoma(txt, x, y, a){
    const g = this.g, s = outBack(Math.min(1, a)); if(s <= 0) return;
    g.font = '700 54px Oswald, "Arial Narrow", Arial, sans-serif'; const tw = g.measureText(txt).width; x = Math.min(x, VW - 24 - tw * 0.55); x = Math.max(x, 24 + tw * 0.55);
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(0.12);
    g.font = '700 54px Oswald, "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = '#FFFCF5'; g.strokeText(txt, 0, 0); g.fillStyle = '#161412'; g.fillText(txt, 0, 0); g.restore();
  }
  rr(x, y, w, h, r){ const g = this.g; g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  fondoPista(t){
    const g = this.g, horiz = 420;
    // pared y grada
    g.fillStyle = '#EEE7D6'; g.fillRect(0, 0, VW, horiz);
    g.fillStyle = '#E3D9C2'; g.fillRect(0, 150, VW, horiz - 150);
    for(const p of this.gente){ const sal = Math.max(0, Math.sin(t * 9 + p.c * 20)) * (t > 8.2 ? 14 : 4);
      g.fillStyle = p.c > 0.5 ? '#2C2926' : '#5C564B'; g.beginPath(); g.arc(p.x, 250 + p.y - sal, 11, 0, Math.PI * 2); g.fill(); this.rr(p.x - 13, 262 + p.y - sal, 26, p.h, 9); g.fill(); }
    // pancarta
    g.fillStyle = '#161412'; g.fillRect(0, 96, VW, 54);
    g.fillStyle = '#F8F3E8'; g.font = '600 30px Oswald, "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('A QUINTA DE TUI FUTSAL', VW / 2, 124);
    if(this.escudo){ for(const x of [38, VW - 38]){ g.save(); g.beginPath(); g.arc(x, 123, 22, 0, Math.PI * 2); g.clip(); g.drawImage(this.escudo, x - 22, 101, 44, 44); g.restore(); } }
    // suelo de madera con líneas
    const gr = g.createLinearGradient(0, horiz, 0, VH); gr.addColorStop(0, '#C98E58'); gr.addColorStop(1, '#E3A96D'); g.fillStyle = gr; g.fillRect(0, horiz, VW, VH - horiz);
    g.strokeStyle = 'rgba(120,70,30,.18)'; g.lineWidth = 2;
    for(let i = 0; i < 9; i++){ const y = horiz + Math.pow(i / 8, 1.6) * (VH - horiz); g.beginPath(); g.moveTo(0, y); g.lineTo(VW, y); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(0, horiz + 40); g.lineTo(VW, horiz + 40); g.stroke();
    g.beginPath(); g.moveTo(VW / 2 - 40, horiz + 40); g.lineTo(VW / 2 - 140, VH); g.stroke();
    g.beginPath(); g.ellipse(VW / 2 - 90, 720, 150, 60, 0, 0, Math.PI * 2); g.stroke();
    // portería a la derecha
    g.strokeStyle = '#FFFCF5'; g.lineWidth = 9; g.beginPath(); g.moveTo(VW - 30, horiz + 40); g.lineTo(VW - 30, horiz - 90); g.lineTo(VW + 40, horiz - 90); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; for(let i = 0; i < 5; i++){ g.beginPath(); g.moveTo(VW - 30 + i * 14, horiz - 90); g.lineTo(VW - 30 + i * 14, horiz + 40); g.stroke(); }
  }
  ponerMundo(m){ this.mundo = mundoValido(m); if(this.parado) this.pintar(this.ult || 0); }
  /* Dónde está el dibujo y cómo se mueve en cada momento (de 2,6 s a 11 s) */
  tray(t){
    const m = this.mundo, S = this.suelo();
    const r = {x: 360, y: S, dir: 1, modo: 'quieto', squash: 0, rot: 0, sombra: true, giro: 0};
    const cae = () => { const a = (t - 2.6) / 0.7; r.x = 220; r.y = lerp(-120, S, a * a); if(a > 0.92) r.squash = 1 - (a - 0.92) / 0.08; };
    const fin = () => { const b = t - 7.6; r.x = 360; r.modo = 'fiesta'; r.y = S - Math.abs(Math.sin(b * 5.2)) * 46; r.squash = Math.max(0, Math.cos(b * 10.4)) * 0.25 * (r.y > S - 6 ? 1 : 0); };
    if(m.mov === 'corre'){
      if(t < 3.3) cae(); else if(t < 3.6){ r.x = 220; r.squash = Math.sin((t - 3.3) / 0.3 * Math.PI) * 0.9; }
      else if(t < 6.0){ const a = (t - 3.6) / 2.4; r.x = lerp(220, 520, ease(a)); r.modo = 'corre'; if(t > 4.9 && t < 5.55){ const b = (t - 4.9) / 0.65; r.y = S - Math.sin(b * Math.PI) * 170; r.modo = 'salto'; r.giro = this.rig ? 0 : b * Math.PI * 2; } }
      else if(t < 7.6){ const a = (t - 6.0) / 1.6; r.x = lerp(520, 360, ease(a)); r.dir = -1; r.modo = 'corre'; }
      else fin();
    } else if(m.mov === 'desliza'){ // baja la ladera en diagonal
      const pend = 0.32;
      if(t < 6.8){ const a = ease((t - 2.6) / 4.2); r.x = lerp(40, 640, a); r.y = this.ladera(r.x); r.rot = pend; r.modo = 'desliza';
        if(t > 4.7 && t < 5.3){ const b = (t - 4.7) / 0.6; r.y -= Math.sin(b * Math.PI) * 120; r.rot = pend - Math.sin(b * Math.PI) * 0.3; } }
      else if(t < 7.6){ const a = ease((t - 6.8) / 0.8); r.x = lerp(640, 360, a); r.y = this.ladera(r.x); r.dir = -1; r.rot = -pend * (1 - a); r.modo = 'desliza'; }
      else { fin(); r.y = this.ladera(360) - Math.abs(Math.sin((t - 7.6) * 5.2)) * 46; }
    } else if(m.mov === 'nada'){
      const W0 = S; r.sombra = false;
      if(t < 7.6){ const ida = t < 5.6, a = ida ? ease((t - 2.6) / 3) : ease((t - 5.6) / 2);
        r.x = ida ? lerp(120, 600, a) : lerp(600, 360, a); r.dir = ida ? 1 : -1; r.rot = 1.25 * r.dir;
        r.y = W0 + this.ph * 0.5 + Math.sin(t * 4) * 10; r.modo = 'nada'; }
      else { r.y = W0 + this.ph * 0.42 + Math.sin(t * 3) * 8; r.modo = 'fiesta'; }
    } else if(m.mov === 'vuela' || m.mov === 'flota'){
      r.sombra = false; const vu = m.mov === 'vuela';
      if(t < 7.6){ const a = (t - 2.6) / 5;
        r.x = vu ? lerp(-60, 780, a) : lerp(160, 540, ease(a)); r.y = (vu ? 560 : 600) + Math.sin(a * Math.PI * (vu ? 3 : 2)) * (vu ? 150 : 90);
        r.rot = vu ? 0.2 + Math.cos(a * Math.PI * 3) * 0.25 : Math.sin(t * 1.5) * 0.35; r.modo = vu ? 'vuela' : 'quieto'; }
      else { const b = t - 7.6; r.x = 360; r.y = 640 + Math.sin(b * 3) * 18; r.rot = Math.sin(b * 2) * 0.08; r.modo = 'fiesta'; }
    } else if(m.mov === 'rueda'){ // el fondo se mueve; el vehículo traquetea
      r.modo = 'rigido';
      if(t < 7.6){ const a = (t - 2.6) / 5; r.x = lerp(-120, 360, ease(Math.min(1, a * 1.6))) + Math.sin(t * 2) * 20; r.y = S - Math.abs(Math.sin(t * 9)) * 7; r.rot = Math.sin(t * 9) * 0.03; }
      else { r.x = 360; r.y = S - Math.abs(Math.sin((t - 7.6) * 6)) * 30; r.rot = Math.sin((t - 7.6) * 6) * 0.05; }
    } else if(m.mov === 'baila'){
      if(t < 3.3) cae(); else { r.x = 360 + Math.sin(t * 2.2) * 150; r.modo = 'baila'; r.y = S - Math.abs(Math.sin(t * 7)) * 22; r.rot = Math.sin(t * 7) * 0.06; if(t >= 7.6) r.x = lerp(r.x, 360, ease((t - 7.6) / 0.4)); }
    } else { // salta / galopa
      const ga = m.mov === 'galopa'; r.modo = ga ? 'rigido' : 'salto';
      if(t < 7.6){ const a = (t - 2.6) / 5, f = ((t - 2.6) * (ga ? 2.4 : 1.6)) % 1;
        r.x = lerp(-80, 560, a); r.y = S - Math.sin(f * Math.PI) * (ga ? 70 : 150); r.squash = f < 0.12 ? 0.6 * (1 - f / 0.12) : 0; r.rot = ga ? Math.sin(f * Math.PI * 2) * 0.12 : 0;
        if(!ga && f < 0.12) r.modo = 'quieto';
        if(t > 6.6){ const b = ease((t - 6.6) / 1); r.x = lerp(r.x, 360, b); } }
      else fin();
    }
    return r;
  }
  suelo(){ const f = this.mundo.fondo; return f === 'agua' ? 600 : f === 'cielo' || f === 'espacio' ? 640 : f === 'nieve' ? 820 : 840; }
  ladera(x){ return 470 + x * 0.33 + 60; }
  escena(t){
    const g = this.g, m = this.mundo;
    this.fondo(t);
    const r = this.tray(t);
    if(m.balon) this.balonFutbol(t);
    if(r.sombra) this.sombra(r.x, m.fondo === 'nieve' ? this.ladera(r.x) : this.suelo(), this.pw * 0.38 * Math.max(0.2, 1 - (this.suelo() - r.y) / 400));
    if(m.mov === 'desliza' && t < 7.6) this.estela(r.x, r.y, t);
    this.muneco(r.x, r.y, t, {dir: r.dir, modo: r.modo, squash: r.squash, giro: r.giro, rot: r.rot});
    if(m.fondo === 'agua') this.aguaDelante(t);
    this.particulas(t);
    if(t > 5.3 && t < 6.3 && m.rotulo) this.onoma(m.rotulo, VW - 170, 300, (t - 5.3) * 3);
    if(t >= 8.0) this.carnet(r.x, r.y - this.ph * (1 - r.squash * 0.2) - 30, t - 8.0);
    if(t >= 8.3) this.confetis(t - 8.3);
    g.font = '600 30px Oswald, "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = ['espacio', 'fiesta', 'noche'].includes(m.fondo) ? 'rgba(248,243,232,.9)' : 'rgba(22,20,18,.85)';
    g.fillText('#EuSonDeAQuinta', VW / 2, VH - 34);
  }
  balonFutbol(t){
    const S = 840; let bx, by, br = 0;
    if(t < 3.6){ bx = 560; by = S - 26; }
    else if(t < 6.0){ const a = (t - 3.6) / 2.4; bx = Math.min(VW - 70, lerp(220, 520, ease(a)) + 95 + (t > 5.3 ? (t - 5.3) * 380 : 0)); by = S - 26 - Math.abs(Math.sin(t * 7)) * 24; br = t * 9; }
    else { bx = VW - 70; by = S - 26 - Math.max(0, Math.sin((t - 6) * 6)) * 30 * Math.max(0, 1 - (t - 6) / 2); br = 54; }
    this.sombra(bx, S, 26); this.balon(bx, by, 26, br);
  }
  cieloGrad(a, b, h){ const g = this.g, gr = g.createLinearGradient(0, 0, 0, h || VH); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, VW, h || VH); }
  nube(x, y, s){ const g = this.g; g.fillStyle = 'rgba(255,255,255,.92)'; for(const [dx, dy, r] of [[0, 0, 40], [38, -18, 46], [82, 0, 38], [40, 12, 40]]){ g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); g.fill(); } }
  pino(x, y, s, c){ const g = this.g; g.fillStyle = '#6B4A2B'; g.fillRect(x - 6 * s, y - 20 * s, 12 * s, 20 * s); g.fillStyle = c || '#2F6B3A';
    for(let i = 0; i < 3; i++){ g.beginPath(); g.moveTo(x, y - (120 - i * 30) * s); g.lineTo(x - (40 + i * 10) * s, y - (40 - i * 8) * s - i * 0); g.lineTo(x + (40 + i * 10) * s, y - (40 - i * 8) * s); g.closePath(); g.fill(); } }
  sol(x, y, r, c){ const g = this.g; g.fillStyle = c || '#FFD45C'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  fondo(t){
    const g = this.g, f = this.mundo.fondo, mueve = this.mundo.mov === 'rueda' ? t * 260 : 0;
    if(f === 'pista') return this.fondoPista(t);
    if(f === 'nieve'){
      this.cieloGrad('#9FD3F0', '#E8F5FB', 600); this.sol(600, 120, 46, '#FFF3C4');
      g.fillStyle = '#C9D8E4'; g.beginPath(); g.moveTo(0, 420); g.lineTo(150, 220); g.lineTo(300, 400); g.lineTo(470, 180); g.lineTo(720, 430); g.lineTo(720, 820); g.lineTo(0, 820); g.fill();
      g.fillStyle = '#fff'; for(const [x, y] of [[150, 220], [470, 180]]){ g.beginPath(); g.moveTo(x, y); g.lineTo(x - 45, y + 60); g.lineTo(x + 45, y + 60); g.fill(); }
      g.fillStyle = '#F7FBFF'; g.beginPath(); g.moveTo(0, this.ladera(0)); g.lineTo(VW, this.ladera(VW)); g.lineTo(VW, VH); g.lineTo(0, VH); g.fill();
      g.fillStyle = '#DCE9F2'; g.beginPath(); g.moveTo(0, this.ladera(0) + 40); g.lineTo(VW, this.ladera(VW) + 60); g.lineTo(VW, VH); g.lineTo(0, VH); g.fill();
      for(const [x, s] of [[70, 0.9], [210, 0.7], [610, 0.8], [690, 0.6]]) this.pino(x, this.ladera(x) - 6, s, '#2E5E45');
      return;
    }
    if(f === 'agua' || f === 'playa'){
      this.cieloGrad('#8ECFF2', '#D9F1FB', 560); this.sol(110, 120, 50); this.nube(420 - (t * 15) % 500, 150, 0.9);
      const mar = f === 'agua' ? 560 : 520;
      const gr = g.createLinearGradient(0, mar, 0, VH); gr.addColorStop(0, '#2C8FC9'); gr.addColorStop(1, '#0E5A8A'); g.fillStyle = gr; g.fillRect(0, mar, VW, VH - mar);
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 4;
      for(let k = 0; k < 4; k++){ const y = mar + 30 + k * 70; g.beginPath(); for(let x = 0; x <= VW; x += 20) g.lineTo(x, y + Math.sin(x / 40 + t * 3 + k) * 6); g.stroke(); }
      if(f === 'playa'){ g.fillStyle = '#F2D59B'; g.beginPath(); g.moveTo(0, 690); for(let x = 0; x <= VW; x += 30) g.lineTo(x, 680 + Math.sin(x / 90) * 14); g.lineTo(VW, VH); g.lineTo(0, VH); g.fill();
        g.fillStyle = '#E4572E'; g.beginPath(); g.moveTo(600, 700); g.arc(600, 700, 70, Math.PI, 0); g.fill(); g.fillStyle = '#6B4A2B'; g.fillRect(597, 700, 6, 130); }
      return;
    }
    if(f === 'cielo'){
      this.cieloGrad('#6EC3F2', '#DDF2FC'); this.sol(620, 110, 48);
      for(let i = 0; i < 6; i++){ const x = ((i * 170 - t * (40 + i * 12)) % 900 + 900) % 900 - 120; this.nube(x, 180 + i * 130 % 640, 0.7 + (i % 3) * 0.25); }
      return;
    }
    if(f === 'espacio' || f === 'noche'){
      this.cieloGrad(f === 'espacio' ? '#0B0D24' : '#14213D', f === 'espacio' ? '#2A1E4F' : '#3A4A6B');
      const r = rnd(5); for(let i = 0; i < 90; i++){ const x = r() * VW, y = r() * (f === 'noche' ? 560 : VH), tw = 0.5 + 0.5 * Math.sin(t * 3 + i); g.fillStyle = `rgba(255,255,240,${0.3 + 0.7 * tw})`; g.fillRect(x, y, 2.5, 2.5); }
      if(f === 'espacio'){ g.fillStyle = '#E4572E'; g.beginPath(); g.arc(590, 200, 70, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#F2C14E'; g.lineWidth = 8; g.beginPath(); g.ellipse(590, 200, 120, 26, -0.3, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#9AA3B5'; g.beginPath(); g.arc(110, 820, 220, 0, Math.PI * 2); g.fill(); }
      else { this.sol(600, 120, 44, '#F4F1DE'); g.fillStyle = '#1F3A2E'; g.fillRect(0, 600, VW, VH - 600); for(const x of [60, 180, 560, 680]) this.pino(x, 640, 0.9, '#0F2A1E'); }
      return;
    }
    if(f === 'fiesta'){
      this.cieloGrad('#1B1030', '#3B1E54');
      for(let i = 0; i < 4; i++){ const a = Math.sin(t * 1.5 + i * 1.7) * 0.5, x = 90 + i * 180; g.save(); g.translate(x, 0); g.rotate(a);
        const gr = g.createLinearGradient(0, 0, 0, 800); gr.addColorStop(0, ['rgba(255,90,90,.45)', 'rgba(90,200,255,.45)', 'rgba(255,220,90,.45)', 'rgba(160,255,120,.45)'][i]); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(-14, 0); g.lineTo(14, 0); g.lineTo(150, 800); g.lineTo(-150, 800); g.fill(); g.restore(); }
      g.fillStyle = '#C9C9D6'; g.beginPath(); g.arc(VW / 2, 70, 40, 0, Math.PI * 2); g.fill();
      for(let y = 600; y < VH; y += 60) for(let x = 0; x < VW; x += 80){ const on = ((x / 80 + y / 60 + Math.floor(t * 4)) % 3) === 0; g.fillStyle = on ? '#F2C14E' : ((x / 80 + y / 60) % 2 ? '#2B1846' : '#3A2260'); g.fillRect(x, y, 80, 60); }
      return;
    }
    // campo, bosque, ciudad
    this.cieloGrad('#8ECFF2', '#E3F4FB', 640); this.sol(610, 110, 46);
    this.nube(((150 - t * 20) % 900 + 900) % 900 - 100, 170, 0.8); this.nube(((520 - t * 12) % 900 + 900) % 900 - 100, 260, 0.6);
    if(f === 'ciudad'){
      const sh = mueve % 720; for(let k = -1; k < 2; k++) for(let i = 0; i < 6; i++){ const x = i * 125 - sh + k * 720, h = 180 + ((i * 53) % 5) * 45;
        g.fillStyle = ['#C9B98F', '#A9B4C2', '#E0C9A6', '#B9A3C9', '#9FC2B2', '#D8A48F'][i]; g.fillRect(x, 640 - h, 110, h);
        g.fillStyle = 'rgba(255,255,255,.6)'; for(let yy = 640 - h + 20; yy < 610; yy += 40) for(let xx = 12; xx < 100; xx += 30) g.fillRect(x + xx, yy, 16, 22); }
      g.fillStyle = '#5B5B63'; g.fillRect(0, 640, VW, VH - 640); g.fillStyle = '#7E7E87'; g.fillRect(0, 640, VW, 24);
      g.fillStyle = '#F8F3E8'; for(let x = -(mueve % 160); x < VW; x += 160) g.fillRect(x, 900, 80, 10);
      return;
    }
    g.fillStyle = '#9CCB6B'; g.beginPath(); g.moveTo(0, 600); g.quadraticCurveTo(200, 520, 420, 590); g.quadraticCurveTo(600, 640, VW, 560); g.lineTo(VW, VH); g.lineTo(0, VH); g.fill();
    const gr = g.createLinearGradient(0, 640, 0, VH); gr.addColorStop(0, '#7DB653'); gr.addColorStop(1, '#5E9A3D'); g.fillStyle = gr; g.fillRect(0, 660, VW, VH - 660);
    const sh = mueve % 900; const arboles = f === 'bosque' ? [40, 140, 250, 470, 590, 690] : [90, 640];
    for(const x0 of arboles){ const x = ((x0 - sh) % 900 + 900) % 900 - 90; this.pino(x, 680, f === 'bosque' ? 1.1 : 0.9); }
    if(f === 'campo'){ g.fillStyle = '#F2C14E'; for(let i = 0; i < 14; i++){ g.beginPath(); g.arc((i * 97 + 30) % VW, 720 + (i * 37) % 200, 5, 0, Math.PI * 2); g.fill(); } }
  }
  aguaDelante(t){ // el agua tapa la parte de abajo de quien nada
    const g = this.g, y0 = 600 + 18;
    g.fillStyle = 'rgba(30,120,180,.55)'; g.beginPath(); g.moveTo(0, y0);
    for(let x = 0; x <= VW; x += 20) g.lineTo(x, y0 + Math.sin(x / 35 + t * 4) * 8); g.lineTo(VW, VH); g.lineTo(0, VH); g.fill();
  }
  estela(x, y, t){ const g = this.g; g.fillStyle = 'rgba(255,255,255,.9)'; for(let i = 0; i < 10; i++){ const k = (t * 7 + i * 0.37) % 1; g.beginPath(); g.arc(x - 40 - k * 120, y - k * 60 + Math.sin(i) * 10, 8 * (1 - k) + 2, 0, Math.PI * 2); g.fill(); } }
  particulas(t){
    const g = this.g, p = this.mundo.part; if(p === 'ninguna') return;
    const r = rnd(21);
    for(let i = 0; i < 45; i++){
      const x0 = r() * VW, v = 40 + r() * 80, fase = r() * 10, s = 3 + r() * 6;
      if(p === 'nieve' || p === 'lluvia' || p === 'hojas' || p === 'confeti'){
        const y = ((fase * 90 + t * v * (p === 'lluvia' ? 6 : 1.4)) % (VH + 40)) - 20, x = x0 + Math.sin(t + fase) * (p === 'lluvia' ? 0 : 20);
        if(p === 'nieve'){ g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(x, y, s * 0.7, 0, Math.PI * 2); g.fill(); }
        else if(p === 'lluvia'){ g.strokeStyle = 'rgba(200,225,255,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y + 18); g.stroke(); }
        else { g.save(); g.translate(x, y); g.rotate(t * 2 + fase); g.fillStyle = p === 'hojas' ? ['#D9822B', '#C1442E', '#E2B33B'][i % 3] : ['#E4572E', '#F2C14E', '#2E86AB', '#F8F3E8'][i % 4]; g.fillRect(-s, -s / 2, s * 2, s); g.restore(); }
      } else if(p === 'burbujas'){
        const y = VH - ((fase * 90 + t * v) % (VH - 560)); if(y < 600) continue;
        g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.beginPath(); g.arc(x0 + Math.sin(t * 2 + fase) * 8, y, s, 0, Math.PI * 2); g.stroke();
      } else if(p === 'estrellas'){
        const tw = 0.5 + 0.5 * Math.sin(t * 4 + fase); g.fillStyle = `rgba(255,236,150,${tw})`; const y = (fase * 97) % VH;
        g.save(); g.translate(x0, y); g.rotate(t + fase); g.beginPath(); for(let k = 0; k < 10; k++){ const rr = k % 2 ? s * 0.45 : s * 1.3, a = k * Math.PI / 5; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.fill(); g.restore();
      } else if(p === 'notas'){
        if(i > 14) break; const y = VH - ((fase * 80 + t * v) % VH), x = x0 + Math.sin(t * 2 + fase) * 25;
        g.fillStyle = ['#F2C14E', '#F8F3E8', '#E4572E'][i % 3]; g.font = '700 ' + (26 + s * 3) + 'px Arial'; g.textAlign = 'center'; g.fillText(i % 2 ? '♪' : '♫', x, y);
      }
    }
  }
  sombra(x, y, r){ const g = this.g; g.fillStyle = 'rgba(70,40,15,.25)'; g.beginPath(); g.ellipse(x, y + 4, Math.max(4, r), Math.max(2, r * 0.22), 0, 0, Math.PI * 2); g.fill(); }
  balon(x, y, r, rot){
    const g = this.g; g.save(); g.translate(x, y); g.rotate(rot);
    g.fillStyle = '#FFFCF5'; g.strokeStyle = '#161412'; g.lineWidth = 3.5; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#161412'; for(let i = 0; i < 5; i++){ const a = i * Math.PI * 2 / 5; g.beginPath(); g.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.2, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.arc(0, 0, r * 0.24, 0, Math.PI * 2); g.fill(); g.restore();
  }
  /* El dibujo se mueve: cuerpo en tiras que se balancean, piernas que pisan por turnos, rebote y estiramiento */
  muneco(x, y, t, m){
    if(this.rig) return this.munecoVivo(x, y, t, m);
    const g = this.g, p = this.p, w = this.pw, h = this.ph;
    m = Object.assign({corre: m.modo === 'corre', rigido: m.modo === 'rigido'}, m);
    const fase = t * 13, paso = m.corre ? Math.sin(fase) : 0;
    const bote = m.corre ? Math.abs(Math.sin(fase)) * 12 : 0;
    const sy = 1 - m.squash * 0.28, sx = 1 + m.squash * 0.22;
    g.save(); g.translate(x, y - bote);
    if(m.rot){ g.translate(0, -h / 2); g.rotate(m.rot); g.translate(0, h / 2); }
    g.scale(m.dir * sx, sy);
    if(m.giro) { g.translate(0, -h / 2); g.rotate(m.giro); g.translate(0, h / 2); }
    g.rotate(m.corre ? 0.09 : Math.sin(t * 3) * 0.03);
    const corte = 0.64, tiras = 14, hTop = h * corte, src = p.height * corte;
    for(let i = 0; i < tiras; i++){
      const fy = i / tiras, ond = m.rigido ? 0 : Math.sin(t * 7 + fy * 4) * (1 - fy) * (m.corre ? 7 : 4);
      g.drawImage(p, 0, src * fy, p.width, src / tiras + 1, -w / 2 + ond, -h + hTop * fy, w, hTop / tiras + 1);
    }
    const sh = p.height - src, hb = h - hTop;
    const pie = (lado, lev) => { const sxp = lado ? p.width / 2 : 0, dx = lado ? 0 : -w / 2;
      g.drawImage(p, sxp, src, p.width / 2, sh, dx + (m.corre ? (lado ? -1 : 1) * lev * 0.4 : 0), -hb - lev, w / 2, hb); };
    pie(0, Math.max(0, paso) * 22); pie(1, Math.max(0, -paso) * 22);
    g.restore();
  }
  /* Con esqueleto: piernas, brazos, cuerpo y cabeza se mueven por separado */
  munecoVivo(x, y, t, m){
    const g = this.g, R = this.rig, k = this.k;
    const P = postura(m.modo || 'quieto', t), bote = (P.bote || 0) * this.ph * 0.045;
    g.save(); g.translate(x, y - bote);
    if(m.rot){ g.translate(0, -this.ph / 2); g.rotate(m.rot); g.translate(0, this.ph / 2); }
    g.scale(m.dir * k * (1 + m.squash * 0.16), k * (1 - m.squash * 0.2));
    g.translate(-this.p.width / 2, -(R.pies + 2));
    pintarMalla(g, this.p, R, P);
    g.restore();
  }
  carnet(x, top, a){
    const g = this.g, s = outBack(a / 0.5); if(s <= 0) return;
    const cw = 300, ch = 180, y = Math.max(ch / 2 + 10, top - ch / 2 + 30 + Math.sin(a * 5) * 6);
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(Math.sin(a * 3) * 0.05);
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 20; g.shadowOffsetY = 10;
    g.fillStyle = '#161412'; this.rr(-cw / 2, -ch / 2, cw, ch, 16); g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(248,243,232,.35)'; g.lineWidth = 2; this.rr(-cw / 2 + 7, -ch / 2 + 7, cw - 14, ch - 14, 11); g.stroke();
    if(this.escudo){ g.save(); g.beginPath(); g.arc(-cw / 2 + 56, -ch / 2 + 58, 38, 0, Math.PI * 2); g.clip(); g.drawImage(this.escudo, -cw / 2 + 18, -ch / 2 + 20, 76, 76); g.restore(); }
    g.fillStyle = '#F8F3E8'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = '600 20px Oswald, "Arial Narrow", Arial, sans-serif'; g.fillText('A QUINTA DE TUI', -cw / 2 + 108, -ch / 2 + 42);
    g.font = '600 15px Barlow, Arial, sans-serif'; g.fillStyle = 'rgba(248,243,232,.8)'; g.fillText(this.opc.fundador === false ? 'SOCIO' : 'SOCIO FUNDADOR', -cw / 2 + 108, -ch / 2 + 68); if(this.opc.numero) g.fillText('Nº ' + this.opc.numero, -cw / 2 + 108, -ch / 2 + 88);
    g.fillStyle = '#F8F3E8'; g.font = '600 30px Oswald, "Arial Narrow", Arial, sans-serif';
    const nom = (this.opc.nombre || '').toUpperCase().slice(0, 16);
    g.fillText(nom || '#EUSONDEAQUINTA', -cw / 2 + 22, ch / 2 - 36);
    g.restore();
  }
  confetis(a){
    const g = this.g;
    for(const c of this.confeti){ if(a < c.d) continue; const tt = a - c.d, y = -20 + tt * c.v, x = c.x + Math.sin(tt * 3 + c.a) * 30;
      if(y > VH) continue; g.save(); g.translate(x, y); g.rotate(tt * 4 + c.a); g.fillStyle = c.c; g.fillRect(-c.s / 2, -c.s / 4, c.s, c.s / 2); g.restore(); }
  }
  /* Graba una vuelta completa. Devuelve {blob, ext} o lanza error si el móvil no sabe grabar */
  async grabar(alProgresar){
    if(!this.cv.captureStream || !window.MediaRecorder) throw new Error('Este móvil no deja grabar el vídeo. Prueba con otro navegador (Chrome o Safari actualizados).');
    const tipos = ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const tipo = tipos.find(x => MediaRecorder.isTypeSupported(x)) || '';
    const st = this.cv.captureStream(30), trozos = [];
    const rec = new MediaRecorder(st, tipo ? {mimeType: tipo, videoBitsPerSecond: 4e6} : undefined);
    rec.ondataavailable = e => { if(e.data && e.data.size) trozos.push(e.data); };
    const fin = new Promise(ok => rec.onstop = ok);
    this.stop(); this.ult = 0;
    rec.start(250);
    const ini = performance.now();
    await new Promise(ok => { const f = now => { const t = (now - ini) / 1000; if(t >= DUR){ ok(); return; } this.ult = t; this.pintar(t); alProgresar && alProgresar(t / DUR); requestAnimationFrame(f); }; requestAnimationFrame(f); });
    rec.stop(); await fin; st.getTracks().forEach(x => x.stop());
    const mime = (rec.mimeType || tipo || 'video/webm').split(';')[0];
    this.ult = 0; this.play();
    return {blob: new Blob(trozos, {type: mime}), ext: /mp4/.test(mime) ? 'mp4' : 'webm'};
  }
}

const ACEPTA = 'image/*,.heic,.heif,.pdf,application/pdf';

/* ---------- la pantalla (la usa la app y la vista previa) ----------
   almacen: {listar() -> [{id, url, share_ok}], guardar(blobPNG, share_ok), borrar(item)} */
const CSS = `.dbj-st{position:relative;border-radius:18px;overflow:hidden;background:#EEE7D6;box-shadow:inset 0 2px 6px var(--sh,rgba(0,0,0,.2));margin:6px 0 12px;aspect-ratio:3/4}
.dbj-st canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.dbj-tag{position:absolute;left:10px;top:10px;background:rgba(22,20,18,.82);color:#F8F3E8;border-radius:999px;padding:3px 10px;font-size:.75rem;font-weight:700;letter-spacing:.04em}
.dbj-msg{position:absolute;inset:auto 10px 10px 10px;background:rgba(22,20,18,.86);color:#F8F3E8;border-radius:12px;padding:10px 12px;font-size:.9rem;display:none}
.dbj-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.dbj-grid button{aspect-ratio:1;padding:6px;min-height:0;border-radius:14px;background:repeating-conic-gradient(var(--f2,#E8DEC6) 0 25%,var(--f1,#FCF8EF) 0 50%) 0 0/16px 16px;display:flex;align-items:center;justify-content:center}
.dbj-grid button.on{outline:3px solid var(--cream,#161412);outline-offset:2px}
.dbj-grid img{max-width:100%;max-height:100%;object-fit:contain;display:block}
.dbj-acc{display:grid;gap:10px}.dbj-acc .row{display:flex;gap:8px}.dbj-acc .row>*{flex:1}`;
let cssPuesto = false;
const escH = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
async function ejemplo(ruta){
  const r = await fetch(ruta || 'dibujos/ejemplo.jpg'); if(!r.ok) throw new Error('ejemplo');
  return recortar(await imagen(await r.blob()));
}
/* Animación de muestra (para la página del enlace del WhatsApp) */
async function demo(canvas, opc){
  opc = opc || {};
  const p = await ejemplo(opc.ejemplo);
  const e = new Escena(canvas, p, {escudo: opc.escudo || 'escudo.jpg'}); e.play(); return e;
}
async function compartirVideo(esc, nombre, msg){
  const {blob, ext} = await esc.grabar(f => msg('Preparando el vídeo… ' + Math.round(f * 100) + ' %'));
  const fname = 'dibujo-' + (nombre || 'aquinta').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '') + '.' + ext;
  const file = new File([blob], fname, {type: blob.type});
  if(navigator.canShare && navigator.canShare({files: [file]})){
    try{ await navigator.share({files: [file], text: '#EuSonDeAQuinta'}); return 'Listo.'; }
    catch(e){ if(e && e.name === 'AbortError') return ''; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return 'Vídeo guardado en Descargas.';
}
function montar(el, o){
  if(!cssPuesto){ const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); cssPuesto = true; }
  const nombre = o.nombre || '';
  el.innerHTML = `<div class="box"><h2>${nombre ? escH(nombre) + ': su dibujo cobra vida' : 'Tu dibujo cobra vida'}</h2>
    <p class="muted small" style="margin-top:-6px">Haz una foto al dibujo o súbelo como PDF, JPG, PNG o HEIC. La app mira qué está haciendo y le da vida en su mundo.</p>
    <div class="dbj-st"><canvas></canvas><span class="dbj-tag">EJEMPLO</span><div class="dbj-msg"></div></div>
    <div data-r="mundo" style="display:none;margin:-2px 0 12px"><p class="small" style="margin:0 0 6px"><b>¿Qué hace?</b> <span class="muted" data-r="que"></span></p>
      <div class="chips">${Object.entries(MUNDOS).map(([k, m]) => `<button class="chip" data-m="${k}">${escH(m.t)}</button>`).join('')}</div></div>
    <div class="dbj-acc" data-r="nuevo" style="display:none">
      <button class="full" data-a="guardar">Guardar en su álbum</button>
      <button class="sec" data-a="video">Vídeo para WhatsApp</button>
      <div class="chk" style="margin:0"><input type="checkbox" data-a="share"><span>El club puede enseñarlo en sus redes, sin nombre.</span></div>
    </div>
    <div class="dbj-acc" data-r="ajustes" style="display:none;margin-bottom:10px"><div class="row"><button class="sec" data-a="hoja">Usar la hoja entera</button><button class="sec" data-a="fondo" style="display:none">Ponerle un fondo nuevo</button></div></div>
    <div class="dbj-acc" data-r="album" style="display:none">
      <div class="row"><button class="sec" data-a="video">Vídeo para WhatsApp</button><button class="sec" data-a="borrar">Borrar</button></div>
    </div>
    <input type="file" accept="${ACEPTA}" style="display:none">
    <button class="full" data-a="subir" style="margin-top:10px" ${o.activo ? '' : 'disabled'}>${o.activo ? 'Subir un dibujo' : 'Se estrena con tu carnet activo'}</button>
    ${o.activo ? '' : '<p class="muted small center">Los fundadores lo ven primero. En cuanto tu carnet esté activo, ya puedes subir los suyos.</p>'}
  </div>
  <div class="box" data-r="albumbox" style="display:none"><h3>Su álbum</h3><div class="dbj-grid"></div></div>`;
  const $ = s => el.querySelector(s), $$ = s => el.querySelectorAll(s);
  const cv = $('canvas'), msgEl = $('.dbj-msg'), tag = $('.dbj-tag');
  let esc = null, original = null, prep = null, sel = null, ocupado = false, items = [], mundo = mundoValido(MUNDOS.futbol), pedida = 0;
  const marcarMundo = () => { const k = Object.keys(MUNDOS).find(k => ['fondo', 'mov', 'part'].every(c => MUNDOS[k][c] === mundo[c]));
    $$('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === k)); $('[data-r=que]').textContent = mundo.que ? '· ' + mundo.que : ''; };
  const ponerMundo = m => { mundo = mundoValido(Object.assign({}, mundo, m)); if(esc){ esc.ponerMundo(mundo); esc.reiniciar(2.3); } marcarMundo(); };
  const ajustes = () => {
    const h = $('[data-a=hoja]'), f = $('[data-a=fondo]');
    h.textContent = prep && prep.estilo === 'paisaje' && (mundo.hoja || mundo.tipo === 'paisaje') ? 'Separar el protagonista' : 'Usar la hoja entera';
    f.style.display = prep && prep.fig && mundo.contexto ? '' : 'none';
    f.textContent = prep && prep.estilo === 'contexto' ? 'Ponerle un fondo nuevo' : 'Usar su propio fondo'; };
  const rehacer = (etiqueta, desde) => { prep = preparar(original, mundo, {hoja: mundo.hoja, fondoNuevo: mundo.fondoNuevo}); poner(prep, etiqueta, mundo, desde); ajustes(); };
  const msg = t => { msgEl.textContent = t || ''; msgEl.style.display = t ? 'block' : 'none'; };
  const modo = m => { el.querySelector('[data-r=nuevo]').style.display = m === 'nuevo' ? 'grid' : 'none'; el.querySelector('[data-r=album]').style.display = m === 'album' ? 'grid' : 'none'; el.querySelector('[data-r=mundo]').style.display = m ? '' : 'none'; el.querySelector('[data-r=ajustes]').style.display = m ? 'grid' : 'none'; };
  // fuente: un recorte (canvas) o lo que devuelve preparar()
  const poner = (fuente, etiqueta, mu, desde) => { mundo = mundoValido(mu || MUNDOS.futbol);
    const pr = fuente && fuente.estilo ? fuente : null, p = pr ? null : fuente;
    if(esc){ esc.ponerMundo(mundo); esc.ponerDibujo(p, pr); esc.reiniciar(desde || 0); } else { esc = new Escena(cv, p, {nombre, numero: o.numero, fundador: o.fundador, escudo: o.escudo || 'escudo.jpg', mundo, prep: pr}); esc.play(); }
    tag.textContent = etiqueta || ''; tag.style.display = etiqueta ? '' : 'none'; marcarMundo(); };
  // La IA mira el dibujo y propone su mundo (si no hay IA o falla, se queda el de fútbol y se puede cambiar a mano)
  const interpretar = async p => {
    if(!o.interpretar) return; const yo = ++pedida;
    const k = Math.min(1, 768 / Math.max(p.width, p.height)), c = mk(p.width * k, p.height * k), g2 = c.getContext('2d');
    g2.fillStyle = '#fff'; g2.fillRect(0, 0, c.width, c.height); g2.drawImage(p, 0, 0, c.width, c.height);
    msg('Mirando qué ha dibujado…');
    try{
      const r = await Promise.race([o.interpretar(await aBlob(c, 'image/jpeg', 0.85)), new Promise((_, ko) => setTimeout(() => ko(new Error('tiempo')), 25000))]);
      if(yo === pedida && r && r.fondo){ mundo = mundoValido(r); msg('Preparándolo…'); await new Promise(z => setTimeout(z, 30)); rehacer(''); msg(''); }
      else if(yo === pedida) msg('');
    }catch(e){ if(yo === pedida){ msg('No he podido adivinarlo: elige abajo qué hace.'); setTimeout(() => msg(''), 3500); } }
  };
  const persistir = () => { if(sel && o.almacen && o.almacen.cambiarMundo){ const m2 = Object.assign({}, mundo, {caja: prep && prep.caja, papel: null}); o.almacen.cambiarMundo(sel, m2).then(() => { sel.mundo = m2; }).catch(() => {}); } };
  $('[data-a=hoja]').onclick = () => ocupar(async () => { if(!original) return;
    if(prep && prep.estilo === 'paisaje' && (mundo.hoja || mundo.tipo === 'paisaje')){ mundo.hoja = false; mundo.tipo = 'figura'; } else mundo.hoja = true;
    rehacer('', 0); persistir(); });
  $('[data-a=fondo]').onclick = () => ocupar(async () => { if(!original) return; mundo.fondoNuevo = !(prep && prep.estilo === 'mundo'); rehacer('', 0); persistir(); });
  $$('[data-m]').forEach(b => b.onclick = () => { pedida++; msg(''); const k = b.dataset.m; ponerMundo({fondo: MUNDOS[k].fondo, mov: MUNDOS[k].mov, part: MUNDOS[k].part, rotulo: MUNDOS[k].rotulo, balon: MUNDOS[k].balon, que: ''});
    persistir(); });
  ejemplo(o.ejemplo).then(p => { if(!original && !sel) poner(p, 'EJEMPLO'); }).catch(() => {});
  const ocupar = async (fn) => { if(ocupado) return; ocupado = true; $$('button').forEach(b => b.disabled = true);
    try{ await fn(); }catch(e){ msg(e && e.message ? e.message : 'Algo ha fallado. Inténtalo otra vez.'); setTimeout(() => msg(''), 5000); }
    finally{ ocupado = false; $$('button').forEach(b => b.disabled = b.dataset.a === 'subir' && !o.activo); } };
  const pintarAlbum = async () => {
    if(!o.almacen) return;
    items = await o.almacen.listar();
    el.querySelector('[data-r=albumbox]').style.display = items.length ? '' : 'none';
    $('.dbj-grid').innerHTML = items.map((it, i) => `<button class="sec${sel && sel.id === it.id ? ' on' : ''}" data-i="${i}" aria-label="Dibujo ${i + 1}"><img src="${escH(it.url)}" alt="" loading="lazy"></button>`).join('');
    $$('.dbj-grid [data-i]').forEach(b => b.onclick = () => ocupar(async () => {
      const it = items[+b.dataset.i]; msg('Cargando…');
      const blob = await (await fetch(it.url)).blob(); original = await abrir(blob);
      sel = it; mundo = mundoValido(it.mundo); rehacer(''); modo('album'); msg('');
      $$('.dbj-grid button').forEach(x => x.classList.toggle('on', x === b)); cv.scrollIntoView({behavior: 'smooth', block: 'center'});
    }));
  };
  $('[data-a=subir]').onclick = () => $('input[type=file]').click();
  $('input[type=file]').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if(!f) return;
    ocupar(async () => {
      msg('Abriendo el dibujo…'); original = await abrir(f);
      msg('Despegándolo del papel…'); await new Promise(r => setTimeout(r, 30));
      sel = null; mundo = mundoValido(MUNDOS.futbol); rehacer(''); modo('nuevo'); msg(''); $$('.dbj-grid button').forEach(x => x.classList.toggle('on', false));
      cv.scrollIntoView({behavior: 'smooth', block: 'center'});
    }).then(() => { if(original && !sel) interpretar(original); }); };
  $('[data-a=guardar]').onclick = () => ocupar(async () => {
    if(!o.almacen) throw new Error('No se puede guardar aquí');
    msg('Guardando…');
    const h = prep.hoja, kk = Math.min(1, 1400 / Math.max(h.width, h.height)), c = mk(h.width * kk, h.height * kk), gg = c.getContext('2d');
    gg.fillStyle = '#fff'; gg.fillRect(0, 0, c.width, c.height); gg.drawImage(h, 0, 0, c.width, c.height);
    await o.almacen.guardar(await aBlob(c, 'image/jpeg', 0.88), $('[data-a=share]').checked, Object.assign({}, mundo, {caja: prep.caja, papel: null}));
    modo(''); await pintarAlbum(); sel = items[0] || null;
    if(sel){ $$('.dbj-grid button')[0].classList.add('on'); modo('album'); }
    msg('Guardado en su álbum.'); setTimeout(() => msg(''), 2500);
  });
  $$('[data-a=video]').forEach(b => b.onclick = () => ocupar(async () => {
    if(o.verVideo){ const v = await esc.grabar(f => msg('Preparando el vídeo… ' + Math.round(f * 100) + ' %')); msg(''); o.verVideo(v.blob); return; }
    const r = await compartirVideo(esc, nombre, msg); msg(r); setTimeout(() => msg(''), 2500); }));
  $('[data-a=borrar]').onclick = () => {
    if(!sel) return;
    const b = $('[data-a=borrar]');
    if(b.dataset.ok !== '1'){ b.dataset.ok = '1'; b.textContent = '¿Seguro? Pulsa otra vez'; setTimeout(() => { b.dataset.ok = ''; b.textContent = 'Borrar'; }, 3000); return; }
    b.dataset.ok = ''; b.textContent = 'Borrar';
    ocupar(async () => { await o.almacen.borrar(sel); sel = null; original = null; prep = null; modo(''); await pintarAlbum(); const p = await ejemplo(o.ejemplo); poner(p, 'EJEMPLO'); });
  };
  pintarAlbum().catch(() => {});
  return {parar: () => esc && esc.stop()};
}

window.Dibujos = {abrir, recortar, preparar, esqueleto, MUNDOS, PROMPT_MUNDO, mundoValido, desdeBlob, aBlob, Escena, DUR, ACEPTA, montar, demo};
})();
