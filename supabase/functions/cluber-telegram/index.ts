// Aviso diario (21:00, hora de Madrid) en el grupo de Telegram del club si hay nuevos compradores del carnet en Cluber
// desde el último aviso. Un mensaje por persona con su enlace de WhatsApp ya escrito (no hace falta entrar en la app) y enlace a Gestión → Socios.
// Usa el mismo bot y grupo que telegram-aviso (panel_docs mails/_telegram). Guarda la hora del último aviso en panel_docs config/cluber_telegram.
import { createClient } from "jsr:@supabase/supabase-js@2";
const LINK = "https://hashtag5a.github.io/carnet-quinta-de-tui/#cluber";
const esc = (s: string) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Mismo mensaje que el botón WhatsApp de Gestión → Socios (cluberWa en docs/index.html).
const APP = "https://hashtag5a.github.io/carnet-quinta-de-tui/";
function wa(p: any) {
  const first = String(p.nombre || "").trim().split(/\s+/)[0] || "";
  const nom = first ? first[0].toUpperCase() + first.slice(1).toLowerCase() : "";
  const fam = p.kind === "familiar";
  const t = `Hola${nom ? ", " + nom : ""}. Soy Javi, de A Quinta 👋\n\nYa tenemos ${fam ? (p.qty > 1 ? "pagados tus carnets de familiar" : "pagado tu carnet de familiar") : "tu carnet pagado"}. Gracias.\n\nTe falta lo bonito: tenerlo en el móvil, con tu número para el sorteo del smartwatch del 22.\n\nEntra con el email que usaste en Cluber${p.email ? " (" + p.email + ")" : ""}:\n${APP}\n${fam ? "\nDa de alta a tu familiar desde tu carnet y se activa solo.\n" : ""}\nNo pagues otra vez. En cuanto entres, tu carnet se activa solo.\n\n#eusondeaquinta`;
  return "https://wa.me/34" + String(p.phone || "").replace(/\D/g, "").slice(-9) + "?text=" + encodeURIComponent(t);
}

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
  const { data: nuevos } = await sb.from("cluber_pagos").select("nombre,kind,qty,used,email,phone").gt("created_at", desde).order("paid_at");
  const { data: todos } = await sb.from("cluber_pagos").select("qty,used");
  const sinAlta = (todos || []).filter((p: any) => p.used < p.qty).length;
  let enviado = false;
  if (nuevos && nuevos.length) {
    const send = (text: string) => fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true }) }).then(r => r.json());
    const tipo = (p: any) => p.kind === "familiar" ? ` (familiar 6 €${p.qty > 1 ? " ×" + p.qty : ""})` : " (15 €)";
    const head = [
      `🎟️ <b>${nuevos.length} ${nuevos.length === 1 ? "nuevo comprador" : "nuevos compradores"} del carnet #EuSonDeAQuinta en Cluber</b>`,
      nuevos.map((p: any) => "• " + esc(p.nombre || "Sin nombre") + tipo(p) + (p.used >= p.qty ? " ✅ ya en la app" : "")).join("\n"),
      sinAlta ? `Pendientes de darse de alta en la app: ${sinAlta}. Abajo tienes un mensaje por persona: toca «Enviar WhatsApp», se abre el chat con el texto escrito y solo tienes que enviarlo.` : "Todos están ya en la app.",
      `<a href="${LINK}">Ver la lista en Gestión</a>`,
    ].join("\n\n");
    const r = await send(head);
    if (!r.ok) return Response.json({ ok: false, reason: r.description });
    // Un mensaje por persona (los enlaces de WhatsApp son largos y Telegram corta a 4096 caracteres)
    for (const p of nuevos as any[]) {
      if (p.used >= p.qty) continue;
      const ok = String(p.phone || "").replace(/\D/g, "").length >= 9;
      await send(`<b>${esc(p.nombre || "Sin nombre")}</b>${tipo(p)}\n` + (ok ? `👉 <a href="${wa(p)}">Enviar WhatsApp</a>` : "Sin teléfono en Cluber: avísale por otro lado."));
    }
    enviado = true;
  }
  await sb.from("panel_docs").upsert({ col: "config", id: "cluber_telegram", data: { ultimo: ahora, enviado, nuevos: nuevos?.length || 0 }, updated_at: ahora });
  return Response.json({ ok: true, enviado, nuevos: nuevos?.length || 0 });
});
