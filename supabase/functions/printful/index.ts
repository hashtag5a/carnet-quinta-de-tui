// Printful: productos por encargo de la tienda del carnet.
// Acciones (body {accion}):
//  - importar  (Gestión): trae los productos de la tienda de Printful a la tienda del carnet, con sus tallas.
//                         Los nuevos entran ocultos: Javi les pone precio socio, precio sin carnet y enlace de Cluber.
//  - enviar    (Gestión o cron): junta todos los pedidos pagados que aún no se han pedido y hace UN pedido a Printful
//                         a la dirección del club. Si printful_config.auto es false, queda en borrador hasta «confirmar».
//  - confirmar (Gestión, {envio}): confirma un borrador; Printful lo cobra a la tarjeta del club y empieza a fabricar.
//  - estado    (Gestión o cron): pone al día el estado de los envíos (fabricando, enviado + seguimiento).
//  - diario    (cron 21:00 Madrid): estado + enviar.
// Secretos: PRINTFUL_TOKEN (token privado de la tienda «Manual order platform / API»), opcional PRINTFUL_STORE_ID.
import { createClient } from "jsr:@supabase/supabase-js@2";

const API = "https://api.printful.com";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const ESTADO: Record<string, string> = { draft: "borrador", pending: "fabricando", inprocess: "fabricando", onhold: "fabricando", partial: "enviado", fulfilled: "enviado", canceled: "cancelado", failed: "error" };

let storeId: string | null = null;
async function pf(path: string, init: RequestInit = {}) {
  const token = (Deno.env.get("PRINTFUL_TOKEN") || "").trim();
  if (!token) throw new Error("Falta el token de Printful (PRINTFUL_TOKEN)");
  const H: Record<string, string> = { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  if (path !== "/stores") {
    storeId ??= Deno.env.get("PRINTFUL_STORE_ID") || null;
    if (!storeId) {
      const st = await pf("/stores").catch(() => null);
      storeId = st && st[0]?.id ? String(st[0].id) : "";
    }
    if (storeId) H["X-PF-Store-Id"] = storeId;
  }
  const r = await fetch(API + path, { ...init, headers: { ...H, ...(init.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || (j.code && j.code >= 300)) throw new Error(`Printful ${path}: ${j?.error?.message || j?.result || r.status}`);
  return j.result;
}

async function telegram(sb: any, text: string) {
  const bot = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!bot) return;
  const { data } = await sb.from("panel_docs").select("data").eq("col", "mails").eq("id", "_telegram").maybeSingle();
  const chat = (data as any)?.chat_id;
  if (chat) await fetch(`https://api.telegram.org/bot${bot}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true }) });
}

// ---------- importar ----------
async function importar(sb: any) {
  const lista: any[] = [];
  for (let off = 0; off < 1000; off += 100) {
    const pg = await pf(`/store/products?limit=100&offset=${off}`);
    lista.push(...(pg || []));
    if (!pg || pg.length < 100) break;
  }
  const res = { productos: 0, nuevos: 0, tallas: 0 };
  for (const it of lista) {
    const d = await pf(`/store/products/${it.id}`);
    const sp = d.sync_product || {}, vs: any[] = (d.sync_variants || []).filter((v: any) => !v.is_ignored);
    if (!vs.length) continue;
    res.productos++;
    const img = sp.thumbnail_url || vs[0]?.files?.find((f: any) => f.type === "preview")?.preview_url || null;
    const pvp = Math.max(...vs.map((v: any) => +v.retail_price || 0)) || null;
    const { data: ya } = await sb.from("prizes").select("id").eq("printful_product_id", sp.id).maybeSingle();
    let prizeId = ya?.id;
    if (!prizeId) {
      // nuevo: oculto hasta que Javi le ponga precio socio y enlace de Cluber
      const { data: nw, error } = await sb.from("prizes").insert({ name: sp.name, image_url: img, active: false, printful_product_id: sp.id,
        price_eur: pvp, price_public: null, cost_points: Math.max(1, Math.round((pvp || 1) * 100)),
        description: "Se hace por encargo: tarda unos 10 días en llegar." }).select("id").single();
      if (error) throw new Error(error.message);
      prizeId = nw.id; res.nuevos++;
    }
    const colores = new Set(vs.map((v: any) => v.color).filter(Boolean));
    let i = 0;
    for (const v of vs) {
      const nombre = [colores.size > 1 ? v.color : null, v.size].filter(Boolean).join(" · ") || String(v.name || "").split(" - ").pop() || "Única";
      const { error } = await sb.from("prize_variants").upsert({ prize_id: prizeId, name: nombre, printful_sync_variant_id: v.id, sort: i++,
        image_url: v.files?.find((f: any) => f.type === "preview")?.preview_url || null,
        active: v.availability_status ? !["discontinued", "out_of_stock"].includes(v.availability_status) : true }, { onConflict: "printful_sync_variant_id" });
      if (error) throw new Error(error.message);
      res.tallas++;
    }
  }
  return res;
}

// ---------- enviar ----------
async function enviar(sb: any) {
  const { data: cfg } = await sb.from("printful_config").select("*").eq("id", 1).maybeSingle();
  const { data: cola, error } = await sb.from("redemptions")
    .select("id,variant_id,variant_name,prizes!inner(name,printful_product_id),prize_variants(printful_sync_variant_id),members(first_name,last_name,member_no)")
    .eq("status", "pendiente").eq("paid", true).is("printful_order_id", null).not("prizes.printful_product_id", "is", null);
  if (error) throw new Error(error.message);
  if (!cola?.length) return { enviados: 0 };
  const rc = cfg?.recipient;
  if (!rc?.address1 || !rc?.city || !rc?.zip) throw new Error("Falta la dirección de entrega de Printful (Gestión → Tienda → Printful)");
  const grupos = new Map<number, number>();
  for (const r of cola) {
    const sv = (r as any).prize_variants?.printful_sync_variant_id;
    if (!sv) throw new Error(`El pedido ${r.id} no tiene talla de Printful`);
    grupos.set(sv, (grupos.get(sv) || 0) + 1);
  }
  const auto = !!cfg?.auto;
  const o = await pf(`/orders${auto ? "?confirm=true" : ""}`, { method: "POST", body: JSON.stringify({
    external_id: "aquinta-" + Date.now(),
    recipient: { name: rc.name || "A Quinta de Tui Futsal", address1: rc.address1, city: rc.city, zip: rc.zip, country_code: rc.country_code || "ES",
      state_code: rc.state_code || undefined, phone: rc.phone || undefined, email: rc.email || undefined },
    items: [...grupos].map(([sync_variant_id, quantity]) => ({ sync_variant_id, quantity })),
  }) });
  const coste = +(o.costs?.total ?? 0) || null;
  await sb.from("printful_envios").insert({ id: o.id, status: o.status, items: cola.length, coste });
  await sb.from("redemptions").update({ printful_order_id: o.id, printful_status: ESTADO[o.status] || o.status }).in("id", cola.map((r: any) => r.id));
  const lineas = cola.map((r: any) => `• ${r.prizes.name} · ${r.variant_name || ""} — ${r.members.first_name} ${r.members.last_name} (nº ${r.members.member_no})`).join("\n");
  await telegram(sb, `👕 <b>${auto ? "Pedido hecho a Printful" : "Pedido a Printful en borrador"}</b> (${cola.length} ${cola.length === 1 ? "prenda" : "prendas"})\n\n${lineas}\n\n` +
    (coste ? `Coste Printful: <b>${coste.toFixed(2).replace(".", ",")} €</b>\n` : "") +
    (auto ? "Llegará a la dirección del club. Cuando llegue, pulsa «Ha llegado» en Gestión → Tienda."
          : `Confírmalo en Gestión → Tienda → Printful para que lo fabriquen.\nhttps://hashtag5a.github.io/carnet-quinta-de-tui/#admin`));
  return { enviados: cola.length, envio: o.id, coste, auto };
}

async function confirmar(sb: any, envio: number) {
  const o = await pf(`/orders/${envio}/confirm`, { method: "POST" });
  await sb.from("printful_envios").update({ status: o.status, coste: +(o.costs?.total ?? 0) || null }).eq("id", envio);
  await sb.from("redemptions").update({ printful_status: ESTADO[o.status] || o.status }).eq("printful_order_id", envio).neq("printful_status", "recibido");
  return { envio, status: o.status };
}

async function estado(sb: any) {
  const { data: abiertos } = await sb.from("printful_envios").select("id,status").is("recibido_at", null).not("status", "in", "(canceled,fulfilled)");
  let n = 0;
  for (const e of abiertos || []) {
    const o = await pf(`/orders/${e.id}`);
    const track = (o.shipments || []).map((s: any) => s.tracking_url).filter(Boolean)[0] || null;
    if (o.status === e.status && !track) continue;
    await sb.from("printful_envios").update({ status: o.status, tracking_url: track, coste: +(o.costs?.total ?? 0) || null }).eq("id", e.id);
    await sb.from("redemptions").update({ printful_status: ESTADO[o.status] || o.status }).eq("printful_order_id", e.id).neq("printful_status", "recibido");
    if (o.status !== e.status && (o.status === "fulfilled" || o.status === "partial")) await telegram(sb, `🚚 <b>Printful ha enviado el pedido ${e.id}</b>${track ? `\nSeguimiento: ${track}` : ""}\n\nCuando llegue, pulsa «Ha llegado» en Gestión → Tienda.`);
    n++;
  }
  return { actualizados: n };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const body = await req.json().catch(() => ({}));
  const accion = String(body.accion || "");
  // Todo menos «diario» (el cron) es solo para administradores del carnet
  if (accion !== "diario") {
    const userSb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
    const { data: admin } = await userSb.rpc("is_admin");
    if (admin !== true) return json({ ok: false, error: "Solo administradores" }, 403);
  }
  try {
    let res: unknown;
    if (accion === "importar") res = await importar(sb);
    else if (accion === "enviar") res = await enviar(sb);
    else if (accion === "confirmar") res = await confirmar(sb, +body.envio);
    else if (accion === "estado") res = await estado(sb);
    else if (accion === "diario") res = { estado: await estado(sb), enviar: await enviar(sb) };
    else return json({ ok: false, error: "Acción desconocida" }, 400);
    await sb.from("panel_docs").upsert({ col: "config", id: "printful", data: { at: new Date().toISOString(), accion, res }, updated_at: new Date().toISOString() });
    return json({ ok: true, ...(res as object) });
  } catch (e) {
    const msg = String((e as Error).message || e);
    await sb.from("panel_docs").upsert({ col: "config", id: "printful", data: { at: new Date().toISOString(), accion, error: msg }, updated_at: new Date().toISOString() });
    if (accion === "diario" && !/Falta el token/.test(msg)) await telegram(sb, `⚠️ Printful: ${msg}`);
    return json({ ok: false, error: msg }, 200);
  }
});
