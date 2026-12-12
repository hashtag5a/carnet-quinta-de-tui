// Convocatorias → Futgal. Entra en «Alineaciones Clubes Móvil» con el usuario de Resultados y Alineaciones del club
// (secretos FUTGAL_ALIN_USER / FUTGAL_ALIN_PASS) y hace lo mismo que el entrenador a mano en el móvil:
//   ver     → busca el partido en Futgal y devuelve la lista de jugadores que tiene (dorsal, titular/suplente, portero, capitán)
//   buscar  → busca una licencia del club por nombre (jugadores de otra categoría)
//   grabar  → guarda titulares, suplentes, dorsales, portero y capitán. Lo grabado es lo que verá el árbitro.
// Solo graba de verdad si el administrador activó «Grabar en Futgal» (panel_docs config/convocatorias.futgalEscritura);
// si no, devuelve lo que mandaría (modo prueba). Solo pueden usarla quienes tienen ese equipo en Convocatorias.
import { createClient } from "jsr:@supabase/supabase-js@2";

const FUT = "https://intranet.futgal.es";
const NP = "/nfg/NPcd/";
const PRIM = "1001665", CLUB = "5232770";
const UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const MAX_T = 5, MAX_S = 7;

const MARK: Record<string, string> = { acute: "́", grave: "̀", uml: "̈", circ: "̂", tilde: "̃" };
const ent = (s: string) => s.replace(/&([a-zA-Z])(acute|grave|uml|circ|tilde);/g, (_, l, k) => (l + MARK[k]).normalize("NFC")).replace(/&ordf;/g, "ª").replace(/&ordm;/g, "º").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
const clean = (s: string) => ent(String(s || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const norm = (s: string) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const words = (s: string) => new Set(norm(s).split(" ").filter(w => w.length > 1 && !["DE", "DEL", "LA", "LAS", "LOS", "DA", "DO", "DAS", "DOS", "Y", "E"].includes(w)));
const mismoNombre = (a: string, b: string) => { const A = words(a), B = words(b); if (!A.size || !B.size) return false; const [p, q] = A.size <= B.size ? [A, B] : [B, A]; return [...p].every(w => q.has(w)) && p.size >= Math.min(2, q.size); };
const slim = (s: string) => clean(s.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " "));

class Futgal {
  jar = new Map<string, string>();
  keep(res: Response) { for (const c of (res.headers as any).getSetCookie?.() || []) { const m = c.match(/^([^=;\s]+)=([^;]*)/); if (m) this.jar.set(m[1], m[2]); } }
  async go(path: string, init: RequestInit = {}) {
    let url = path.startsWith("http") ? path : FUT + path; let opts = init;
    for (let i = 0; i < 6; i++) {
      const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(25000), redirect: "manual", headers: { ...(opts.headers || {}), "User-Agent": UA, "X-Requested-With": "XMLHttpRequest", Cookie: [...this.jar].map(([k, v]) => k + "=" + v).join("; ") } });
      this.keep(res); const loc = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && loc) { await res.body?.cancel(); url = new URL(loc, url).toString(); opts = {}; continue; }
      return new TextDecoder("iso-8859-15").decode(await res.arrayBuffer());
    }
    throw new Error("Futgal: demasiadas redirecciones");
  }
  post(proc: string, q: string) { return this.go(NP + proc + "?" + q, { method: "POST" }); }
  async login() {
    const U = Deno.env.get("FUTGAL_ALIN_USER"), P = Deno.env.get("FUTGAL_ALIN_PASS");
    if (!U || !P) throw new Error("Faltan las claves del usuario de alineaciones de Futgal.");
    await this.go("/nfg/");
    const h = await this.go("/nfg/NLogin", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ NUser: U, NPass: P }).toString() });
    if (/name=["']?NPass/i.test(h) && !/NLogout/i.test(h)) throw new Error("Futgal no acepta el usuario o la clave de alineaciones.");
    await this.go(NP + "NFG_MOV_AlineacionesClubes?cod_primaria=" + PRIM);
  }
}

type PartidoFut = { codacta: string; cod: string; tipo: string; fecha: string; hora: string; cat: string; equipos: string[] };
function partidosFutgal(h: string): PartidoFut[] {
  const out: PartidoFut[] = [];
  const parts = h.split(/<li[\s>]/i).slice(1);
  for (const p of parts) {
    const m = p.match(/cargar_partido\((\d+)\s*,\s*'?(\d+)'?\s*,\s*'?(\d)'?\)/); if (!m) continue;
    const f = (p.match(/Fecha:<\/strong>\s*<span[^>]*>\s*(\d\d)-(\d\d)-(\d{4})/) || []);
    const hora = (p.match(/Hora:<\/strong>\s*<span[^>]*>\s*([\d:]+)/) || [])[1] || "";
    const cat = clean((p.match(/<strong[^>]*id="mayusculas"[^>]*>([\s\S]*?)<\/strong>/) || [])[1] || "");
    const equipos = [...p.matchAll(/<div>\s*&nbsp;([\s\S]*?)<\/div>/g)].map(x => clean(x[1]));
    out.push({ codacta: m[1], cod: m[2], tipo: m[3], fecha: f.length ? `${f[3]}-${f[2]}-${f[1]}` : "", hora, cat, equipos });
  }
  return out;
}

type JugFut = { codp: string; nombre: string; licencia: string; tipoLic: string; covid: string; dorsal: string; titular: boolean; suplente: boolean; portero: boolean; capitan: boolean; demarcacion: string; orden: string };
function jugadoresFutgal(h: string): JugFut[] {
  const out: JugFut[] = [];
  for (const b of h.split(/class="listajugadores"/).slice(1)) {
    const d = b.match(/id="dorsal_(\d+)"\s+value="(\d*)"/) || b.match(/id="dorsal_(\d+)"[^>]*value="(\d*)"/); if (!d) continue;
    const codp = d[1];
    const tag = (id: string) => (b.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`)) || [""])[0];
    const tit = tag("titular_" + codp), sup = tag("suplente_" + codp);
    const attr = (t: string, a: string) => (t.match(new RegExp(`${a}="([^"]*)"`)) || [])[1] || "";
    const hid = (n: string) => (b.match(new RegExp(`id="${n}_${codp}"\\s+value="([^"]*)"`)) || b.match(new RegExp(`name="${n}_${codp}"[^>]*value="([^"]*)"`)) || [])[1] || "";
    out.push({
      codp, dorsal: d[2], nombre: clean((b.match(/<td style="width:300px;">([\s\S]*?)<br>/) || [])[1] || ""),
      licencia: attr(tit, "data-licencia"), tipoLic: attr(tit, "data-tipo_licencia"), covid: attr(tit, "data-protocolo-covid") || "0",
      titular: /checked/.test(tit), suplente: /checked/.test(sup), portero: /checked/.test(tag("portero_" + codp)), capitan: /checked/.test(tag("capitan_" + codp)),
      demarcacion: hid("cod_demarcacion"), orden: hid("orden"),
    });
  }
  return out;
}

// Campos del formulario NFG_Mov (equipo técnico y datos ocultos) tal como los deja Futgal, para mandarlos igual.
function formFutgal(h: string): [string, string][] {
  const i = h.search(/<form[^>]*name="NFG_Mov"/); if (i < 0) return [];
  const f = h.slice(i, h.indexOf("</form>", i));
  const out: [string, string][] = [];
  const re = /<input[^>]*type="hidden"[^>]*>|<select[\s\S]*?<\/select>/gi;
  for (const m of f.matchAll(re)) {
    const t = m[0]; const name = (t.match(/name="([^"]+)"/) || [])[1]; if (!name) continue;
    if (/^<input/i.test(t)) { out.push([name, (t.match(/value="([^"]*)"/) || [])[1] || ""]); continue; }
    const id = (t.match(/id="([^"]+)"/) || [])[1] || name;
    let v = (t.match(/<option[^>]*value="([^"]*)"[^>]*selected/i) || t.match(/<option[^>]*selected[^>]*value="([^"]*)"/i) || [])[1];
    const js = [...h.matchAll(new RegExp(`\\$\\(['"]#${id}['"]\\)\\.val\\(['"]?([^'")]*)['"]?\\)`, "g"))].pop();
    if (js) v = js[1];
    if (v === undefined) v = (t.match(/<option[^>]*value="([^"]*)"/i) || [])[1] || "0";
    out.push([name, v]);
  }
  return out;
}

// Equipo técnico que ofrece Futgal para este partido: cada desplegable con su valor actual y sus opciones.
const ROLES: Record<string, string> = { entrenador: "Entrenador", entrenador2: "2º entrenador", auxiliar2: "Auxiliar", delegados_equipo: "Delegado", delegados_campo: "Delegado de campo" };
const bonito = (s: string) => { const t = s.includes(",") ? s.split(",").slice(1).join(" ").trim() + " " + s.split(",")[0].trim() : s; return t.toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b(De|Del|La|Las|Los|Da|Do|Das|Dos|E|Y)\b/g, w => w.toLowerCase()).replace(/\s+/g, " ").trim(); };
function tecnicosFutgal(h: string) {
  const vals = new Map(formFutgal(h));
  const i = h.search(/<form[^>]*name="NFG_Mov"/); if (i < 0) return [];
  const f = h.slice(i, h.indexOf("</form>", i));
  const out: any[] = [];
  for (const m of f.matchAll(/<select[\s\S]*?<\/select>/gi)) {
    const t = m[0]; const campo = (t.match(/name="([^"]+)"/) || [])[1]; if (!campo) continue;
    const lab = clean((f.match(new RegExp(`<label[^>]*for="${campo}"[^>]*>([\\s\\S]*?)<\/label>`)) || [])[1] || "");
    const opciones: { v: string; n: string }[] = [];
    for (const o of t.matchAll(/<option[^>]*value="([^"]*)"[^>]*>([\s\S]*?)<\/option>/gi)) if (!opciones.some(x => x.v === o[1])) opciones.push({ v: o[1], n: o[1] === "0" ? "No presenta" : bonito(clean(o[2])) });
    out.push({ campo, rol: ROLES[campo] || lab || campo, valor: vals.get(campo) || "0", opciones });
  }
  return out;
}

const BLOQUEOS: [RegExp, string][] = [
  [/obtenida por el\/la (?:á|&aacute;|a)rbitro/i, "El árbitro ya ha descargado la alineación: ahora solo la puede cambiar él en el acta."],
  [/No es posible realizar la alineaci(?:ó|&oacute;|o)n previa/i, "Este partido no admite alineación previa en Futgal: hay que dar las licencias al árbitro."],
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const json = (o: unknown, status = 200) => Response.json(o, { status, headers: CORS });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const auth = req.headers.get("Authorization") || "";
  const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  let body: any = {}; try { body = await req.json(); } catch { /* vacío */ }
  const accion = String(body.accion || "ver");
  try {
    const { data: pd } = await admin.from("panel_docs").select("data").eq("col", "partidos").eq("id", String(body.partidoId || "")).maybeSingle();
    const partido: any = pd?.data; if (!partido) return json({ ok: false, error: "No encuentro ese partido en el calendario." });
    const eid = String(partido.equipoId || "");
    const { data: puede } = await user.rpc("conv_puede", { eid });
    if (puede !== true) return json({ ok: false, error: "No tienes acceso a este equipo." }, 403);
    const { data: me } = await user.rpc("panel_me");
    const { data: cfg } = await admin.from("panel_docs").select("data").eq("col", "config").eq("id", "convocatorias").maybeSingle();
    const escribir = !!(cfg?.data as any)?.futgalEscritura;
    const { data: pls } = await admin.from("conv_plantillas").select("cod,nombre").eq("equipo_id", eid);
    const cods = new Set((pls || []).map((p: any) => String(p.cod)));

    const F = new Futgal(); await F.login();
    const lista = partidosFutgal(await F.post("NFG_Mov_AlineacionesClubes_Partidos", `cod_primaria=${PRIM}&codigo_club=${CLUB}`));
    const delDia = lista.filter(p => p.fecha === partido.fecha);
    let elegido = delDia.filter(p => cods.has(p.cod));
    if (elegido.length !== 1 && (pls || []).length) elegido = delDia.filter(p => p.equipos.some(n => (pls || []).some((q: any) => norm(q.nombre) === norm(n))));
    if (elegido.length !== 1) elegido = lista.filter(p => cods.has(p.cod)).length === 1 && !delDia.length ? lista.filter(p => cods.has(p.cod)) : elegido;
    if (elegido.length !== 1) return json({ ok: false, error: elegido.length ? "Hay más de un partido de este equipo ese día en Futgal." : "Futgal todavía no tiene abierta la alineación de este partido (o el equipo no está enlazado en Ajustes).", partidos: lista.map(p => `${p.fecha} ${p.hora} · ${p.cat} · ${p.equipos.join(" - ")}`) });
    const P = elegido[0];
    const alin = await F.post("NFG_Mov_AlineacionesClubes_Alineacion", `cod_primaria=${PRIM}&codacta=${P.codacta}&${P.tipo === "1" ? "cod_equipo_casa" : "cod_equipo_fuera"}=${P.cod}`);
    for (const [re, txt] of BLOQUEOS) if (re.test(alin)) return json({ ok: false, bloqueado: true, error: txt });
    if (!/grabar_equipo|NFG_Mov/.test(alin)) return json({ ok: false, error: "Futgal no ha abierto la pantalla de alineación.", detalle: slim(alin).slice(0, 400) });
    const leer = async () => {
      const h = await F.post("NFG_Mov_AlineacionesClubes_Alineacion_Exe", `&cod_primaria=${PRIM}&ver_alineacion=1&cod_acta=${P.codacta}&cod_equipo=${P.cod}`);
      return { jug: jugadoresFutgal(h), esquema: (h.match(/\$\('#esquema'\)\.val\((\d+)\)/) || [])[1] || "" };
    };
    const info = { codacta: P.codacta, cod: P.cod, casa: P.tipo === "1", fecha: P.fecha, hora: P.hora, equipos: P.equipos, escribir };

    if (accion === "ver") {
      const { jug } = await leer();
      return json({ ok: true, ...info, jugadores: jug, tecnicos: tecnicosFutgal(alin) });
    }

    if (accion === "buscar") {
      const nombre = String(body.nombre || "").trim(); if (!nombre) return json({ ok: false, error: "Falta el nombre." });
      const ws = norm(nombre).split(" ").filter(w => w.length > 1);
      const encontrados: any[] = []; let crudo = "";
      for (const ap of [...ws.slice(1), ws[0]].slice(0, 3)) {
        const h = await F.post("NFG_Mov_BuscadorLicencias_AlineacionesClubes_Exe", new URLSearchParams({ cod_primaria: PRIM, buscar: "1", codacta: P.codacta, tipo_juego: "3", codigoclub: CLUB, codequipo: P.cod, Sch_Nombre: "", Sch_Apellido1: ap, Sch_Apellido2: "", Sch_DNI: "", alineacion_equipo: "1" }).toString());
        crudo = crudo || h;
        for (const m of h.matchAll(/(?:anadir_jugador|validar_covid)\(\s*['"]?\w*['"]?\s*,\s*(\{[\s\S]*?\})\s*\)/g)) {
          const o: any = {}; for (const kv of m[1].matchAll(/(\w+)\s*:\s*(?:'([^']*)'|"([^"]*)"|([\w.-]+))/g)) o[kv[1]] = kv[2] ?? kv[3] ?? kv[4] ?? "";
          if (o.cod_licencia && !encontrados.some(x => x.codp === String(o.cod_licencia))) encontrados.push({ codp: String(o.cod_licencia), nombre: clean(o.nombre || ""), licencia: String(o.codigo_licencia || "") + String(o.codigo_adicional || ""), tipoLic: String(o.codigo_tipo_licencia ?? "0"), covid: String(o.protocolo_covid ?? "0") });
        }
        if (encontrados.some(x => mismoNombre(x.nombre, nombre))) break;
      }
      const buenos = encontrados.filter(x => mismoNombre(x.nombre, nombre));
      if (!encontrados.length) await admin.from("panel_docs").upsert({ col: "config", id: "futgal_alin_debug", data: { fecha: new Date().toISOString(), nombre, crudo: crudo.replace(/\s+/g, " ").slice(0, 20000) } });
      return json({ ok: true, ...info, resultados: buenos.length ? buenos : encontrados.slice(0, 8) });
    }

    if (accion === "grabar") {
      const sel: any[] = Array.isArray(body.jugadores) ? body.jugadores : [];
      const T = sel.filter(j => j.rol === "T"), S = sel.filter(j => j.rol === "S");
      const errores: string[] = [];
      if (!T.length) errores.push("Marca a los titulares.");
      if (T.length > MAX_T) errores.push(`Como mucho ${MAX_T} titulares.`);
      if (S.length > MAX_S) errores.push(`Como mucho ${MAX_S} suplentes.`);
      const port = T.filter(j => j.portero); if (port.length !== 1) errores.push("Tiene que haber un portero titular, y solo uno.");
      const ds = sel.map(j => String(j.dorsal ?? "").trim());
      if (ds.some(d => !/^\d{1,2}$/.test(d))) errores.push("Falta algún dorsal.");
      if (new Set(ds).size !== ds.length) errores.push("Hay dorsales repetidos.");
      if (sel.some(j => !/^\d+$/.test(String(j.codp || "")))) errores.push("Hay jugadores sin licencia de Futgal.");
      if (sel.filter(j => j.capitan).length > 1) errores.push("Solo puede haber un capitán.");
      const tec: Record<string, string> = body.tecnicos && typeof body.tecnicos === "object" ? body.tecnicos : {};
      if (tec.entrenador && tec.entrenador !== "0" && tec.entrenador2 && tec.entrenador2 === tec.entrenador) errores.push("Los dos entrenadores no pueden ser la misma persona.");
      if (errores.length) return json({ ok: false, error: errores.join(" ") });
      const { jug: antes, esquema } = await leer();
      const prev = new Map(antes.map(j => [j.codp, j]));
      const q: [string, string][] = [["cod_primaria", PRIM], ["codigo_club", CLUB], ["grabar_tecnicos", "1"], ["grabar_jugadores", "1"], ["total_titulares", String(T.length)], ["total_suplentes", String(S.length)]];
      const porteros = [...T, ...S].filter(j => j.portero).map(j => String(j.codp));
      q.push(["total_porteros", porteros.join(",")]);
      const v = (j: any, k: keyof JugFut, def = "") => String(j[k] ?? (prev.get(String(j.codp)) as any)?.[k] ?? def);
      for (const j of T) q.push(["titulares", String(j.codp)], ["dni_titulares", v(j, "licencia")], ["tipo_licencia_titulares", v(j, "tipoLic", "0")], ["dorsales_titulares", String(j.dorsal)], ["chequeo_covid", v(j, "covid", "0")], ["cod_demarcacion", prev.get(String(j.codp))?.demarcacion || "0"], ["orden", prev.get(String(j.codp))?.orden || "0"]);
      for (const j of S) q.push(["suplentes", String(j.codp)], ["dni_suplentes", v(j, "licencia")], ["tipo_licencia_suplentes", v(j, "tipoLic", "0")], ["dorsales_suplentes", String(j.dorsal)], ["chequeo_covid_suplentes", v(j, "covid", "0")], ["cod_demarcacion_suplentes", prev.get(String(j.codp))?.demarcacion || "0"]);
      for (const p of porteros) q.push(["porteros", p]);
      q.push(["porteros_nuevos", ""], ["capitan_nuevos", ""]);
      const cap = String((sel.find(j => j.capitan) || {}).codp || "");
      for (const [k, val] of formFutgal(alin)) q.push([k, k === "capitan" ? cap : (ROLES[k] && /^\d+$/.test(String(tec[k] ?? ""))) ? String(tec[k]) : val]);
      q.push(["cod_esquema", esquema]);
      const envio = q.map(([k, val]) => encodeURIComponent(k) + "=" + encodeURIComponent(val)).join("&");
      const resumen = { titulares: T.map(j => `${j.dorsal} ${j.nombre || prev.get(String(j.codp))?.nombre || j.codp}${j.portero ? " (portero)" : ""}${j.capitan ? " (capitán)" : ""}`), suplentes: S.map(j => `${j.dorsal} ${j.nombre || prev.get(String(j.codp))?.nombre || j.codp}${j.portero ? " (portero)" : ""}${j.capitan ? " (capitán)" : ""}`) };
      const log = async (extra: any) => {
        const { data: l } = await admin.from("panel_docs").select("data").eq("col", "config").eq("id", "futgal_alin_log").maybeSingle();
        const arr = (((l?.data as any)?.items) || []).slice(-19);
        arr.push({ fecha: new Date().toISOString(), por: (me as any)?.email || "", partido: body.partidoId, codacta: P.codacta, escribir, ...resumen, ...extra });
        await admin.from("panel_docs").upsert({ col: "config", id: "futgal_alin_log", data: { items: arr } });
      };
      if (!escribir) { await log({ simulado: true, envio }); return json({ ok: true, simulado: true, ...info, ...resumen }); }
      const r = await F.post("NFG_Mov_AlineacionesClubes_Alineacion_Exe", envio);
      const { jug: despues } = await leer();
      const okT = T.every(j => despues.some(d => d.codp === String(j.codp) && d.titular && d.dorsal === String(j.dorsal)));
      const okS = S.every(j => despues.some(d => d.codp === String(j.codp) && d.suplente && d.dorsal === String(j.dorsal)));
      const mensaje = slim(r).slice(0, 300);
      await log({ simulado: false, mensaje, comprobado: okT && okS });
      return json({ ok: okT && okS, ...info, ...resumen, mensaje, jugadores: despues, error: okT && okS ? undefined : "Futgal no ha guardado todo. Revísalo en Futgal: " + mensaje });
    }
    return json({ ok: false, error: "Acción desconocida." }, 400);
  } catch (e) {
    return json({ ok: false, error: String((e as Error)?.message || e) });
  }
});
