// Aviso diario (21:00, hora de Madrid) en el grupo de Telegram del club si hay nuevos compradores del carnet en Cluber
// desde el último aviso. Enlace directo a Gestión → Socios («Pagados en Cluber sin alta»), donde están los botones de WhatsApp.
// Usa el mismo bot y grupo que telegram-aviso (panel_docs mails/_telegram). Guarda la hora del último aviso en panel_docs config/cluber_telegram.
import { createClient } from "jsr:@supabase/supabase-js@2";
const LINK = "https://hashtag5a.github.io/carnet-quinta-de-tui/#cluber";
const esc = (s: string) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

Deno.serve(async () => {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!token) return Response.json({ ok: false, reason: "falta TELEGRAM_BOT_TOKEN" });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: tgRow } = await sb.from("panel_docs").select("data").eq("col", "mails").eq("id", "_telegram").maybeSingle();
  const chat = (tgRow?.data as any)?.chat_id;
  if (!chat) return Response.json({ ok: false, reason: "sin grupo de Telegram" });
  const { data: stRow } = await sb.from("panel_docs").select("data").eq("col", "config").eq("id", "cluber_telegram").maybeSingle();
  const desde = (stRow?.data as any)?.ultimo || new Date(Date.now() - 24 * 3600e3).toISOString();
  const ahora = new Date().toISOString();
  const { data: nuevos } = await sb.from("cluber_pagos").select("nombre,kind,qty,used").gt("created_at", desde).order("paid_at");
  const { data: todos } = await sb.from("cluber_pagos").select("qty,used");
  const sinAlta = (todos || []).filter((p: any) => p.used < p.qty).length;
  let enviado = false;
  if (nuevos && nuevos.length) {
    const lineas = nuevos.map((p: any) => "• " + esc(p.nombre || "Sin nombre") + (p.kind === "familiar" ? ` (familiar 6 €${p.qty > 1 ? " ×" + p.qty : ""})` : " (15 €)") + (p.used >= p.qty ? " ✅ ya en la app" : ""));
    const txt = [
      `🎟️ <b>${nuevos.length} ${nuevos.length === 1 ? "nuevo comprador" : "nuevos compradores"} del carnet #EuSonDeAQuinta en Cluber</b>`,
      lineas.join("\n"),
      sinAlta ? `Pendientes de darse de alta en la app: ${sinAlta}.` : "Todos están ya en la app.",
      `👉 <a href="${LINK}">Enviarles el WhatsApp desde Gestión</a>`,
    ].join("\n\n");
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat, text: txt, parse_mode: "HTML", disable_web_page_preview: true }) }).then(r => r.json());
    if (!r.ok) return Response.json({ ok: false, reason: r.description });
    enviado = true;
  }
  await sb.from("panel_docs").upsert({ col: "config", id: "cluber_telegram", data: { ultimo: ahora, enviado, nuevos: nuevos?.length || 0 }, updated_at: ahora });
  return Response.json({ ok: true, enviado, nuevos: nuevos?.length || 0 });
});
