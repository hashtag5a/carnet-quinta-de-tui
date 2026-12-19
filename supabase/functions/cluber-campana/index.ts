// Pagos del carnet en Cluber: entra en Cluber, lee los pedidos pagados de las campañas del carnet (socio 15 € y familiar 6 €),
// los guarda en cluber_pagos y activa los carnets pendientes de la app de esas mismas personas (apply_cluber_payments).
// La lanza pg_cron cada 20 minutos de 8:00 a 23:59 (hora de Madrid). Los ids de campaña están en settings «cluber_campanas».
import { createClient } from "jsr:@supabase/supabase-js@2";

const CLUB = "64a6e5bad24f26c9d03649eaa142aeed9c0910b6"; // A Quinta de Tui Futsal en Cluber

Deno.serve(async () => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const info: any = { at: new Date().toISOString(), pedidos: 0, nuevos: 0, activados: 0, errores: [] };
  try {
    const { data: st } = await sb.from("settings").select("value").eq("key", "cluber_campanas").maybeSingle();
    const camps: Record<string, string> = st?.value || {};
    const user = "0034" + (Deno.env.get("CLUBER_USER") || "").replace(/\D/g, "").slice(-9);
    const r = await fetch("https://api.cluber.es/api/authentication_token", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ username: user, password: (Deno.env.get("CLUBER_PASS") || "").trim() }) });
    const j = await r.json().catch(() => ({}));
    if (!j.token) throw new Error("Cluber no deja entrar (" + r.status + ")");
    const H = { Authorization: "Bearer " + j.token, Accept: "application/json" };
    const { data: ya } = await sb.from("cluber_pagos").select("order_id");
    const vistos = new Set((ya || []).map((x: any) => x.order_id));
    for (const [kind, id] of Object.entries(camps)) {
      if (kind !== "socio" && kind !== "familiar") continue;
      const rows: any[] = [];
      for (let page = 1; page <= 30; page++) {
        const rr = await fetch(`https://app.cluber.es/api/clubs/${CLUB}/purchables/${id}/charges-orders?page=${page}&limit=100`, { headers: H });
        if (!rr.ok) throw new Error(`Cluber campaña ${kind}: ${rr.status}`);
        const js = await rr.json(); const ms = js.results || []; rows.push(...ms);
        if (!ms.length || rows.length >= (js.count || 0)) break;
      }
      for (const c of rows) {
        if (c.status !== "PAID") continue;
        const o = c.purchableItemOrder || {}; const per = c.person || o.person || {};
        const orderId = String(o.id || c.id);
        const qty = (o.items || []).reduce((n: number, it: any) => n + (+it.amount || 1), 0) || 1;
        info.pedidos++;
        if (vistos.has(orderId)) continue;
        const { error } = await sb.from("cluber_pagos").insert({
          order_id: orderId, kind, qty, email: per.email || null, phone: per.phone || null,
          nombre: [per.name, per.surname].filter(Boolean).join(" ") || null, paid_at: c.collectAt || null,
        });
        if (error) info.errores.push(error.message); else info.nuevos++;
      }
    }
    const { data: n, error } = await sb.rpc("apply_cluber_payments");
    if (error) info.errores.push(error.message); else info.activados = n;
    // Tienda: productos con enlace de Cluber (pago con tarjeta). Cada pago marca como pagado su pedido de la app
    // (mismo email o teléfono de la familia). El aviso de Telegram sale solo (trigger redemption_aviso).
    // Si alguien paga en Cluber sin pedido en la app, se avisa una vez por Telegram.
    info.tienda = 0;
    const { data: prods } = await sb.from("prizes").select("id,name,card_url").not("card_url", "is", null);
    const { data: stT } = await sb.from("panel_docs").select("data").eq("col", "config").eq("id", "cluber_tienda").maybeSingle();
    const vistosT = new Set<string>(((stT?.data as any)?.vistos) || []);
    const sueltos: string[] = [];
    for (const p of prods || []) {
      const cid = String(p.card_url).match(/campaigns\/([0-9a-f]+)/i)?.[1];
      if (!cid) continue;
      for (let page = 1; page <= 10; page++) {
        const rr = await fetch(`https://app.cluber.es/api/clubs/${CLUB}/purchables/${cid}/charges-orders?page=${page}&limit=100`, { headers: H });
        if (!rr.ok) { info.errores.push(`Cluber tienda ${p.name}: ${rr.status}`); break; }
        const js = await rr.json(); const ms = js.results || [];
        for (const c of ms) {
          if (c.status !== "PAID") continue;
          const o = c.purchableItemOrder || {}; const per = c.person || o.person || {};
          const orderId = "t" + p.id + ":" + String(o.id || c.id);
          if (vistosT.has(orderId)) continue;
          const { data: rid, error: e2 } = await sb.rpc("apply_cluber_tienda", { p_prize: p.id, p_order: orderId, p_email: per.email || null, p_phone: per.phone || null });
          if (e2) { info.errores.push(e2.message); continue; }
          vistosT.add(orderId);
          if (rid) info.tienda++;
          else sueltos.push(`• ${[per.name, per.surname].filter(Boolean).join(" ") || "Sin nombre"}${per.phone ? " · " + per.phone : ""} (${p.name})`);
        }
        if (!ms.length || page * 100 >= (js.count || 0)) break;
      }
    }
    await sb.from("panel_docs").upsert({ col: "config", id: "cluber_tienda", data: { vistos: [...vistosT] }, updated_at: new Date().toISOString() });
    if (sueltos.length && Deno.env.get("TELEGRAM_BOT_TOKEN")) {
      const { data: tgRow } = await sb.from("panel_docs").select("data").eq("col", "mails").eq("id", "_telegram").maybeSingle();
      const chat = (tgRow?.data as any)?.chat_id;
      if (chat) await fetch(`https://api.telegram.org/bot${Deno.env.get("TELEGRAM_BOT_TOKEN")}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chat, text: `💳 Han pagado en Cluber sin pedido en la app del carnet:\n\n${sueltos.join("\n")}\n\nEntrégasela igual en el pabellón; ya está pagada.` }) });
    }
  } catch (e) { info.errores.push(String((e as Error).message || e)); }
  await sb.from("panel_docs").upsert({ col: "config", id: "cluber_campana", data: info, updated_at: new Date().toISOString() });
  return new Response(JSON.stringify(info), { headers: { "Content-Type": "application/json" } });
});
