// Plantillas para Convocatorias: entra en Futgal, abre la ficha de cada equipo del club y copia los jugadores
// y jugadoras con licencia. Lo lanza pg_cron los martes después del bot de calendario y el botón
// «Actualizar plantillas» del panel. Guarda en conv_plantillas (una fila por equipo de Futgal) y lo enlaza
// con nuestro equipo del panel; si no sabe cuál es, lo deja sin enlazar para que el administrador lo elija.
// Un enlace elegido a mano no se toca.
import { createClient } from "jsr:@supabase/supabase-js@2";

const FUT = "https://intranet.futgal.es";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const jar = new Map<string, string>();
function keep(res: Response) { const all = (res.headers as any).getSetCookie ? (res.headers as any).getSetCookie() : []; for (const c of all) { const m = c.match(/^([^=;\s]+)=([^;]*)/); if (m) jar.set(m[1], m[2]); } }
const cookie = () => [...jar].map(([k, v]) => k + "=" + v).join("; ");
async function go(path: string, init: RequestInit = {}): Promise<Response> {
  let url = path.startsWith("http") ? path : FUT + path; let opts = init;
  for (let i = 0; i < 6; i++) { const res = await fetch(url, { ...opts, redirect: "manual", headers: { ...(opts.headers || {}), "User-Agent": UA, Cookie: cookie() } }); keep(res); const loc = res.headers.get("location"); if (res.status >= 300 && res.status < 400 && loc) { await res.body?.cancel(); url = new URL(loc, url).toString(); opts = {}; continue; } return res; }
  throw new Error("Demasiadas redirecciones");
}
const text = async (r: Response) => new TextDecoder("iso-8859-15").decode(await r.arrayBuffer());
const MARK: Record<string, string> = { acute: "\u0301", grave: "\u0300", uml: "\u0308", circ: "\u0302", tilde: "\u0303" };
const ent = (s: string) => s.replace(/&([a-zA-Z])(acute|grave|uml|circ|tilde);/g, (_, l, k) => (l + MARK[k]).normalize("NFC")).replace(/&ordf;/g, "ª").replace(/&ordm;/g, "º").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
const clean = (s: string) => ent(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const norm = (s: string) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();
const CATS = ["PREBENJAMIN", "BENJAMIN", "ALEVIN", "INFANTIL", "CADETE", "JUVENIL", "SENIOR", "FEMENINO"];
const catOf = (s: string) => { const n = norm(s); return CATS.find(c => n.includes(c)) || ""; };
const levelOf = (s: string) => { const n = norm(s); return /PREF/.test(n) ? "PREF" : /PRIMERA|1ª|1A\b/.test(n) ? "1" : /SEGUNDA|2ª|2A\b/.test(n) ? "2" : /TERCERA|3ª/.test(n) ? "3" : ""; };
const letterOf = (s: string) => ((String(s).match(/"([A-Z])"\s*$/) || String(s).match(/"([A-Z])"/) || [])[1] || "");
// Nombre de Futgal «APELLIDOS, NOMBRE» → «Nombre Apellidos»
const bonito = (s: string) => { const t = s.includes(",") ? s.split(",").slice(1).join(" ").trim() + " " + s.split(",")[0].trim() : s; return t.toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b(De|Del|La|Las|Los|Da|Do|Das|Dos|E|Y)\b/g, w => w.toLowerCase()).replace(/\s+/g, " ").trim(); };

async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const informe: Record<string, any> = { fecha: new Date().toISOString(), equipos: 0, jugadores: 0, sinEnlazar: [] as string[] };
  try {
    await text(await go("/nfg/"));
    await text(await go("/nfg/NLogin", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ NUser: Deno.env.get("FUTGAL_USER")!, NPass: Deno.env.get("FUTGAL_PASS")! }).toString() }));
    const club = await text(await go("/nfg/NPcd/NFG_VerMiClub?cod_primaria=1000110"));
    const teams = new Map<string, string>();
    for (const m of club.matchAll(/NFG_VisEquipos\?cod_primaria=1000102&(?:amp;)?Codigo_Equipo=(\d+)["'][^>]*>([\s\S]*?)<\/a>/gi)) if (!teams.has(m[1])) teams.set(m[1], clean(m[2]));
    if (!teams.size) throw new Error("Futgal: no se encontraron equipos (¿sesión caducada?)");
    const fut = await pool([...teams], 4, async ([cod, nombre]) => {
      const h = await text(await go(`/nfg/NPcd/NFG_VisEquipos?cod_primaria=1000102&Codigo_Equipo=${cod}`));
      const flat = ent(h.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<[^>]+>/g, "|")).replace(/\s*\|[\s|]*/g, "|");
      const categoria = ((flat.match(/Categoría:\|([^|]+)\|/) || [])[1] || "").trim();
      const comps = [...new Set((flat.match(/[^|]*FUTGAL[^|]*/gi) || []).map(s => s.trim()))];
      const i0 = h.search(/Jugadores \(\d+\)/); const rest = i0 >= 0 ? h.slice(i0) : "";
      const i1 = rest.search(/(Delegados|Entrenadores|T(?:&eacute;|é|e)cnicos|Auxiliares|Oficiales)\s*\(\d+\)/);
      const sec = i1 > 0 ? rest.slice(0, i1) : rest;
      const jug: { lic: string; nombre: string; futgal: string }[] = [];
      for (const m of sec.matchAll(/NFG_GC_VisLicencia\?[^"']*cod_licencia=(\d+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)) {
        const n = clean(m[2]); if (n && !jug.some(j => j.lic === m[1])) jug.push({ lic: m[1], nombre: bonito(n), futgal: n });
      }
      return { cod, nombre, categoria, comps, jugadores: jug };
    });
    const { data: eqDocs } = await sb.from("panel_docs").select("id,data").eq("col", "equipos");
    const eqs = (eqDocs || []).map((d: any) => [d.id, d.data] as [string, any]);
    const { data: prev } = await sb.from("conv_plantillas").select("cod,equipo_id");
    const fijo = new Map((prev || []).filter((r: any) => r.equipo_id).map((r: any) => [r.cod, r.equipo_id]));
    const usados = new Set<string>(fijo.values() as any);
    const enlazar = (t: typeof fut[number]) => {
      // 1) la competición de Futgal coincide con la de nuestro equipo
      const porComp = eqs.filter(([id, e]) => !usados.has(id) && e.competicion && t.comps.some(c => norm(c) === norm(e.competicion) || norm(e.competicion).includes(norm(c)) || norm(c).includes(norm(e.competicion))));
      if (porComp.length === 1) return porComp[0][0];
      // 2) categoría + nivel + letra
      const ref = t.categoria + " " + t.comps.join(" ");
      const cat = catOf(ref), lvl = levelOf(ref), let_ = letterOf(t.nombre) || "A";
      let pool = eqs.filter(([id, e]) => !usados.has(id) && catOf(e.categoria) === cat);
      if (lvl) { const p2 = pool.filter(([, e]) => levelOf(e.categoria) === lvl); if (p2.length) pool = p2; }
      const byLetter = pool.filter(([, e]) => (letterOf(e.nombre) || "A") === let_);
      if (byLetter.length === 1) return byLetter[0][0];
      if (pool.length === 1) return pool[0][0];
      return null;
    };
    for (const t of fut.filter(t => t.jugadores.length)) {
      let eid = fijo.get(t.cod) || null;
      if (!eid) { eid = enlazar(t); if (eid) usados.add(eid); }
      if (!eid) informe.sinEnlazar.push(`${t.categoria} · ${t.nombre}`);
      await sb.from("conv_plantillas").upsert({ cod: t.cod, nombre: t.nombre, categoria: t.categoria, equipo_id: eid, jugadores: t.jugadores, updated_at: new Date().toISOString() });
      informe.equipos++; informe.jugadores += t.jugadores.length;
    }
    informe.ok = true;
  } catch (e) { informe.ok = false; informe.error = String((e as Error)?.message || e); }
  await sb.from("panel_docs").upsert({ col: "config", id: "futgal_plantillas", data: informe });
  return Response.json(informe, { headers: CORS });
});
