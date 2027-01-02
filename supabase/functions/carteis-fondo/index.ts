// Pregunta por Telegram qué fondo poñer nos carteis da fin de semana e garda a resposta.
// Mesmo bot e grupo ca telegram-aviso. Dúas entradas:
//  - pg_cron cada 10 minutos: luns desde as 10:00 pregunta (se hai partidos); martes ás 16:30 recorda. Publícase o martes ás 19:00.
//  - Telegram (webhook, só cos botóns): garda o fondo premido. Vén asinado coa cabeceira secreta.
// Estado: panel_docs, col 'carteles_ig', id = sábado (AAAA-MM-DD), data:
//   { fondo?, patrocinadores?, elixido_por?, mensaxe_id?, preguntado_en?, recordado_en?, sen_partidos?,
//     preguntar?: true (pregunta xa, sen agardar ao luns), cando?: 'o martes 5 ás 19:00',
//     avisar?: 'texto' (mándase ao grupo e bórrase), publicado?: {...} }
// Publica unha tarefa programada de Claude con Metricool (ver tools/carteles/README.md).
// Non pide JWT porque Telegram non o manda; sen a cabeceira secreta só se pode disparar a revisión, que non repite nada.
import { createClient } from "jsr:@supabase/supabase-js@2";

const MOSTRAS = "https://raw.githubusercontent.com/hashtag5a/carnet-quinta-de-tui/4c68dfed440f28b0846cec474d49e49dee95b468/tools/carteles/mostras/";
const SEMPRE: [string, string][] = [["tui-aloia", "Monte Aloia"], ["tui-catedral", "Catedral"], ["tui-puente", "Ponte"], ["tui-casco", "Casco vello"],
  ["futsal-pista", "Pista"], ["futsal-porteria", "Portería"], ["futsal-pizarra", "Encerado"], ["futsal-balon", "Balón"], ["patrocinadores", "Patrocinadores"]];
const TEMPADA: Record<string, [string, string][]> = {
  nadal: [["navidad", "Nadal neve"], ["navidad-elegante", "Nadal verde"], ["navidad-juvenil", "Nadal neon"]],
  magosto: [["magosto", "Magosto"]], samain: [["samain", "Samaín"]], "": [],
};
const tempada = (sab: string) => { const d = sab.slice(5); return d >= "12-01" || d <= "01-06" ? "nadal" : d >= "10-15" && d <= "11-02" ? "samain" : d > "11-02" && d <= "11-20" ? "magosto" : ""; };
const fondos = (sab: string) => [...TEMPADA[tempada(sab)], ...SEMPRE];
// se ninguén contesta: un claro (Nadal con neve, Magosto ou o amencer no Aloia)
const porDefecto = (sab: string) => ({ nadal: "navidad", magosto: "magosto" } as Record<string, string>)[tempada(sab)] || "tui-aloia";

const mais = (f: string, n: number) => { const d = new Date(f + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function madrid() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const dia = `${p.year}-${p.month}-${p.day}`;
  return { dia, hora: `${p.hour}:${p.minute}`, sem: new Date(dia + "T12:00:00Z").getUTCDay() };
}

function teclado(sab: string, d: any) {
  const b = fondos(sab).map(([id, n], i) => ({ text: `${d.fondo === id ? "✅ " : ""}${i + 1}. ${n}`, callback_data: `f|${sab}|${id}` }));
  const filas = []; for (let i = 0; i < b.length; i += 2) filas.push(b.slice(i, i + 2));
  if (d.fondo !== "patrocinadores") filas.push([{ text: d.patrocinadores ? "✅ Cos patrocinadores enriba" : "➕ Poñer tamén os patrocinadores", callback_data: `p|${sab}|x` }]);
  return { inline_keyboard: filas };
}
function pe(sab: string, d: any) {
  const nome = (id: string) => fondos(sab).find(([x]) => x === id)?.[1] || id;
  const cando = d.cando || "o martes ás 19:00";
  const dm = `${+sab.slice(8)}/${+sab.slice(5, 7)}`;
  return d.fondo
    ? `✅ Carteis do ${dm}: ${nome(d.fondo)}${d.patrocinadores && d.fondo !== "patrocinadores" ? ", cos patrocinadores" : ""}.\n\nSaen en Instagram ${cando}. Ata entón podes cambialo premendo outro.`
    : `🎨 Que fondo lles poño aos carteis do ${dm}?\n\nPreme un botón e esquécete. Saen en Instagram ${cando}. Se non dis nada, vai o de ${nome(porDefecto(sab))}.`;
}

Deno.serve(async (req) => {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!token) return Response.json({ ok: false, reason: "falta TELEGRAM_BOT_TOKEN" });
  const tg = (m: string, body: unknown) => fetch(`https://api.telegram.org/bot${token}/${m}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch((e) => ({ ok: false, description: String(e) }));
  const segredo = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("carteis-fondo:" + token)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfg } = await sb.from("panel_docs").select("data").eq("col", "mails").eq("id", "_telegram").maybeSingle();
  const chat = (cfg?.data as any)?.chat_id;
  if (!chat) return Response.json({ ok: false, reason: "sen grupo de Telegram" });
  const ler = async (sab: string) => ((await sb.from("panel_docs").select("data").eq("col", "carteles_ig").eq("id", sab).maybeSingle()).data?.data || {}) as any;
  // le de novo antes de gardar, para non pisar o que apuntase outro entre medias
  const gardar = async (sab: string, cambios: Record<string, unknown>) => { const d = { ...(await ler(sab)), ...cambios }; const { error } = await sb.from("panel_docs").upsert({ col: "carteles_ig", id: sab, data: d }); if (error) throw new Error(error.message); return d; };

  // ---- resposta de Telegram ----
  const cab = req.headers.get("x-telegram-bot-api-secret-token");
  if (cab) {
    if (cab !== segredo) return new Response("non", { status: 401 });
    const u = await req.json().catch(() => ({}));
    if (u.message?.chat?.type === "private") { // vídeos de partidos que manda Javi: van á función xogadas-telegram
      await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/xogadas-telegram`, { method: "POST", headers: { "Content-Type": "application/json", "x-telegram-bot-api-secret-token": segredo }, body: JSON.stringify(u) }).catch((e) => console.error(String(e)));
      return Response.json({ ok: true });
    }
    if (u.message?.migrate_to_chat_id && u.message.chat?.id === chat) {
      await sb.from("panel_docs").update({ data: { ...(cfg!.data as any), chat_id: u.message.migrate_to_chat_id } }).eq("col", "mails").eq("id", "_telegram");
      return Response.json({ ok: true });
    }
    const q = u.callback_query;
    if (!q) return Response.json({ ok: true });
    const di = (text: string) => tg("answerCallbackQuery", { callback_query_id: q.id, text });
    const [que, sab, id] = String(q.data || "").split("|");
    if (q.message?.chat?.id !== chat || !/^\d{4}-\d\d-\d\d$/.test(sab || "")) { await di("Non vale"); return Response.json({ ok: true }); }
    let d = await ler(sab);
    if (d.publicado || sab < mais(madrid().dia, -1)) { await di("Xa están publicados: agora non se pode cambiar"); return Response.json({ ok: true }); }
    const quen = [q.from?.first_name, q.from?.last_name].filter(Boolean).join(" ");
    if (que === "f" && fondos(sab).some(([x]) => x === id)) d = await gardar(sab, { fondo: id, elixido_por: quen, elixido_en: new Date().toISOString() });
    else if (que === "p") d = await gardar(sab, { patrocinadores: !d.patrocinadores });
    else { await di("Non vale"); return Response.json({ ok: true }); }
    await di(que === "f" ? "Feito. Xa me encargo eu" : d.patrocinadores ? "Cos patrocinadores" : "Sen patrocinadores");
    await tg("editMessageCaption", { chat_id: chat, message_id: q.message.message_id, caption: pe(sab, d), reply_markup: teclado(sab, d) });
    return Response.json({ ok: true });
  }

  // ---- revisión programada ----
  const { dia, hora, sem } = madrid();
  const sab = sem === 0 ? mais(dia, -1) : mais(dia, 6 - sem);
  let d = await ler(sab);
  const feito: string[] = [], fallos: string[] = [];
  if (d.avisar) {
    const texto = d.avisar;
    d = await gardar(sab, { avisar: null });
    const r = await tg("sendMessage", { chat_id: chat, text: texto, disable_web_page_preview: true });
    if (r.ok) feito.push("aviso"); else { fallos.push(r.description); await gardar(sab, { avisar: texto }); }
  }
  const toca = d.preguntar || (sem === 1 && hora >= "10:00") || (sem === 2 && hora < "18:10");
  if (toca && !d.preguntado_en && !d.publicado) {
    const { data: ps } = await sb.from("panel_docs").select("data").eq("col", "partidos").gte("data->>fecha", mais(sab, -1)).lte("data->>fecha", mais(sab, 1));
    const hai = (ps || []).some((p: any) => !["cancelado", "aplazado"].includes(p.data.estado));
    if (hai) {
      const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/carteis-fondo`;
      const info = await tg("getWebhookInfo", {});
      if (info.result?.url !== url) {
        const w = await tg("setWebhook", { url, secret_token: segredo, allowed_updates: ["callback_query", "message", "my_chat_member"] });
        if (!w.ok) fallos.push("webhook: " + w.description);
      }
      const t = tempada(sab);
      const r = await tg("sendPhoto", { chat_id: chat, photo: `${MOSTRAS}fondos${t ? "-" + t : ""}.jpg`, caption: pe(sab, d), reply_markup: teclado(sab, d) });
      if (r.ok) { d = await gardar(sab, { preguntado_en: new Date().toISOString(), preguntar: false, mensaxe_id: r.result.message_id }); feito.push("pregunta"); } else fallos.push(r.description);
    } else if (!d.sen_partidos && sem === 2 && hora >= "17:40") { // o luns aínda poden entrar: Futgal revísase o martes ás 17:30
      d = await gardar(sab, { sen_partidos: true, preguntar: false });
      await tg("sendMessage", { chat_id: chat, text: "Esta fin de semana non hai partidos en Futgal. Se non aparece ningún, non publico carteis." });
      feito.push("sen partidos");
    }
  }
  if (sem === 2 && hora >= "16:30" && hora < "18:10" && d.preguntado_en && !d.fondo && !d.recordado_en && !d.publicado) {
    const r = await tg("sendMessage", { chat_id: chat, reply_parameters: { message_id: d.mensaxe_id, allow_sending_without_reply: true }, text: "Falta o fondo dos carteis. Un toque nun botón e listo. Se non, vai o de sempre." });
    if (r.ok) { await gardar(sab, { recordado_en: new Date().toISOString() }); feito.push("recordatorio"); } else fallos.push(r.description);
  }
  return Response.json({ ok: !fallos.length, sab, feito, fallos });
});
