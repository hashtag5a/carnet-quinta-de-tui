// Avisa a Javi por Telegram (mismo bot y grupo que telegram-aviso) antes de cada publicación de Instagram,
// y le dice si le toca mandar WhatsApp, subir stories, las dos cosas o nada. Lo lanza pg_cron cada 5 minutos.
// Cada aviso es una fila de panel_docs (col 'avisos_ig', id = uuid del post en Metricool) con data:
//   { titulo, hora: 'AAAA-MM-DDTHH:MM' (hora de Madrid), antelacion?: 15,
//     whatsapp?: { texto, imaxe? }, stories?: { imaxes: [url], ligazon? }, nota?, aviso? }
// aviso sustituye la cabecera entera (para las pruebas).
// La función apunta avisado_para = hora. Si la hora cambia después, vuelve a avisar.
import { createClient } from "jsr:@supabase/supabase-js@2";
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// 'AAAA-MM-DDTHH:MM' en hora de Madrid → milisegundos UTC (vale en invierno y en verano)
function madrid(h: string): number {
  const base = Date.parse(h.slice(0, 16) + ":00Z");
  if (isNaN(base)) return NaN;
  const desfase = (t: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - Math.floor(t / 60000) * 60000;
  };
  return base - desfase(base - desfase(base));
}

Deno.serve(async () => {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!token) return Response.json({ ok: false, reason: "falta TELEGRAM_BOT_TOKEN" });
  const tg = (m: string, body: unknown) => fetch(`https://api.telegram.org/bot${token}/${m}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch((e) => ({ ok: false, description: String(e) }));
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfg } = await sb.from("panel_docs").select("data").eq("col", "mails").eq("id", "_telegram").maybeSingle();
  const chat = (cfg?.data as any)?.chat_id;
  if (!chat) return Response.json({ ok: false, reason: "sin grupo de Telegram" });
  const { data: rows, error } = await sb.from("panel_docs").select("id,data").eq("col", "avisos_ig");
  if (error) return Response.json({ ok: false, reason: error.message });

  const ahora = Date.now(), enviados: string[] = [], fallos: string[] = [];
  for (const r of rows || []) {
    const a = r.data as Record<string, any>;
    const t = madrid(String(a.hora || ""));
    if (isNaN(t)) { fallos.push(`${r.id}: hora no válida`); continue; }
    if (a.avisado_para === a.hora) continue;
    // desde 15 min antes (o lo que diga el aviso) hasta 60 min después, por si algo se retrasó
    if (ahora < t - (a.antelacion ?? 15) * 60e3 || ahora > t + 60 * 60e3) continue;

    const w = a.whatsapp, s = a.stories, h = a.hora.slice(11, 16);
    const toca = w && s ? "Tócache mandar o WhatsApp e subir as stories" : w ? "Tócache mandar o WhatsApp. Stories, non" : s ? "Tócache subir as stories. WhatsApp, non" : "Ti non tes que facer nada: nin WhatsApp nin stories";
    const cabeza = await tg("sendMessage", {
      chat_id: chat, parse_mode: "HTML", disable_web_page_preview: true,
      text: a.aviso ? esc(a.aviso) : [`📣 <b>Ás ${h} sae en Instagram: ${esc(a.titulo)}</b>`, `${w || s ? "👉" : "✅"} ${toca}.`, a.nota ? esc(a.nota) : ""].filter(Boolean).join("\n\n"),
    });
    if (!cabeza.ok) { fallos.push(`${r.id}: ${cabeza.description}`); continue; }
    // se apunta ya: si falla una imagen, no se repite todo el aviso cada 5 minutos
    await sb.from("panel_docs").update({ data: { ...a, avisado_para: a.hora, avisado_en: new Date().toISOString() } }).eq("col", "avisos_ig").eq("id", r.id);
    enviados.push(r.id);

    const foto = async (url: string, pie: string) => {
      const f = await tg("sendPhoto", { chat_id: chat, photo: url, caption: pie });
      if (f.ok) return;
      fallos.push(`${r.id}: ${f.description}`);
      await tg("sendMessage", { chat_id: chat, text: `${pie}: ${url}` });
    };
    if (w) {
      // mensaje limpio, tal cual va a WhatsApp: la imagen con el texto de pie (o el texto solo) y un botón para copiarlo
      const txt = String(w.texto || "");
      const kb = txt && txt.length <= 256 ? { inline_keyboard: [[{ text: "📋 Copiar o texto", copy_text: { text: txt } }]] } : undefined;
      const pieCabe = txt.length <= 1024;
      let conPie = false;
      if (w.imaxe) {
        const f = await tg("sendPhoto", { chat_id: chat, photo: w.imaxe, caption: pieCabe ? txt : undefined, reply_markup: pieCabe ? kb : undefined });
        conPie = f.ok && pieCabe;
        if (!f.ok) { fallos.push(`${r.id}: ${f.description}`); await tg("sendMessage", { chat_id: chat, text: `Imaxe para o WhatsApp: ${w.imaxe}` }); }
      }
      if (txt && !conPie) {
        const m = await tg("sendMessage", { chat_id: chat, disable_web_page_preview: true, text: txt, reply_markup: kb });
        if (!m.ok) fallos.push(`${r.id}: ${m.description}`);
      }
    }
    if (s) {
      const im = s.imaxes || [];
      for (let i = 0; i < im.length; i++) await foto(im[i], `Story ${i + 1} de ${im.length}`);
      if (s.ligazon) {
        const m = await tg("sendMessage", { chat_id: chat, parse_mode: "HTML", disable_web_page_preview: true, text: `Ligazón para o adhesivo da story:\n\n<pre>${esc(s.ligazon)}</pre>`, reply_markup: s.ligazon.length <= 256 ? { inline_keyboard: [[{ text: "📋 Copiar a ligazón", copy_text: { text: s.ligazon } }]] } : undefined });
        if (!m.ok) fallos.push(`${r.id}: ${m.description}`);
      }
    }
  }
  return Response.json({ ok: !fallos.length, enviados, fallos });
});
