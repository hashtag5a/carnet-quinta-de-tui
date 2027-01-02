// Recolle os vídeos que Javi lle manda ao bot por chat privado e gárdaos no bucket privado 'xogadas' (saen menores).
// - Telegram: chega reenviado desde carteis-fondo (o webhook é un só), coa mesma cabeceira secreta.
// - Claude: GET ?que=lista | bot, con x-chave temporal (xogadas_config 'chave' = sha256, con caducidade).
// Só acepta a quen abriu o chat co enlace de alta dun só uso (xogadas_config 'alta' -> 'dono').
import { createClient } from "jsr:@supabase/supabase-js@2";
const MAX = 20 * 1024 * 1024; // tope de descarga da API de bots
const hex = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!token) return Response.json({ ok: false }, { status: 500 });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const tg = (m: string, b: unknown) => fetch(`https://api.telegram.org/bot${token}/${m}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()).catch((e) => ({ ok: false, description: String(e) }));
  const conf = async (c: string) => { const { data } = await sb.from("xogadas_config").select("valor,caduca").eq("clave", c).maybeSingle(); return data && (!data.caduca || new Date(data.caduca) > new Date()) ? data.valor as string : null; };
  const segredo = await hex("carteis-fondo:" + token);

  if (req.method === "GET") {
    const k = req.headers.get("x-chave"), v = await conf("chave");
    if (!k || !v || await hex(k) !== v) return new Response("non", { status: 401 });
    if (new URL(req.url).searchParams.get("que") === "bot") {
      const [me, w] = await Promise.all([tg("getMe", {}), tg("getWebhookInfo", {})]);
      return Response.json({ bot: me.result?.username, webhook: w.result });
    }
    const { data } = await sb.from("xogadas_videos").select("*").order("creado");
    for (const v of (data || []) as any[]) if (v.ruta && v.estado === "gardado") v.url = (await sb.storage.from("xogadas").createSignedUrl(v.ruta, 3600)).data?.signedUrl;
    return Response.json(data);
  }

  if (req.headers.get("x-telegram-bot-api-secret-token") !== segredo) return new Response("non", { status: 401 });
  const m = (await req.json().catch(() => ({}))).message;
  if (m?.chat?.type !== "private") return Response.json({ ok: true });
  const di = (text: string) => tg("sendMessage", { chat_id: m.chat.id, text, reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } });
  const quen = String(m.from?.id), dono = await conf("dono");

  const alta = /^\/start (\S+)$/.exec(m.text || "")?.[1];
  if (!dono && alta && alta === await conf("alta")) {
    const { error } = await sb.from("xogadas_config").insert({ clave: "dono", valor: quen }); // clave primaria: só entra o primeiro
    if (error) return Response.json({ ok: true });
    await sb.from("xogadas_config").update({ caduca: new Date().toISOString() }).eq("clave", "alta");
    await di("Listo, Javi. Mándame aquí os vídeos dos partidos, todos os que queiras e sen escoller. Cando vexas un 👍, xa o teño.");
    return Response.json({ ok: true });
  }
  if (quen !== dono) return Response.json({ ok: true }); // a calquera outro, nin contestar
  const foto = m.photo?.at(-1), doc = m.document && /^(video|image)\//.test(m.document.mime_type || "") ? m.document : null;
  const f = m.video || doc || foto;
  if (!f) { if (!/^\/start/.test(m.text || "")) await di("Aquí só recollo vídeos e fotos dos partidos. Para o demais, no chat de Claude."); else await di("Xa estás dado de alta. Mándame os vídeos."); return Response.json({ ok: true }); }

  const traballo = async () => {
    const fila = { id: f.file_unique_id, nome: f.file_name || null, tipo: f.mime_type || (foto ? "image/jpeg" : "video/mp4"), bytes: f.file_size || null, segundos: f.duration || null, ancho: f.width || null, alto: f.height || null, texto: m.caption || null };
    const { data: xa } = await sb.from("xogadas_videos").select("estado,creado").eq("id", fila.id).maybeSingle();
    const ok = () => tg("setMessageReaction", { chat_id: m.chat.id, message_id: m.message_id, reaction: [{ type: "emoji", emoji: "👍" }] }).then((r) => r.ok || di("👍 Recibido"));
    if (xa?.estado === "gardado") return void await ok();
    if (xa?.estado === "recibindo" && Date.now() - +new Date(xa.creado) < 120000) return; // reintento de Telegram
    if ((fila.bytes || 0) > MAX) {
      await sb.from("xogadas_videos").upsert({ ...fila, estado: "grande" });
      return void await di(`Este pesa ${Math.round(fila.bytes! / 1048576)} MB e Telegram só me deixa coller ata 20. Mándamo como vídeo normal (non como ficheiro) ou súbeo ao fío de Claude.`);
    }
    await sb.from("xogadas_videos").upsert({ ...fila, estado: "recibindo", creado: new Date().toISOString() });
    try {
      const g = await tg("getFile", { file_id: f.file_id }); if (!g.ok) throw new Error(g.description);
      const r = await fetch(`https://api.telegram.org/file/bot${token}/${g.result.file_path}`); if (!r.ok) throw new Error("descarga " + r.status);
      const ruta = `${new Date(m.date * 1000).toISOString().slice(0, 10)}/${fila.id}.${(g.result.file_path.split(".").pop() || "mp4").replace(/\W/g, "")}`;
      const { error } = await sb.storage.from("xogadas").upload(ruta, await r.arrayBuffer(), { contentType: fila.tipo, upsert: true }); if (error) throw error;
      await sb.from("xogadas_videos").update({ ruta, estado: "gardado" }).eq("id", fila.id); await ok();
    } catch (e) {
      console.error(String((e as Error)?.message || e).replaceAll(token, "***"));
      await sb.from("xogadas_videos").update({ estado: "fallo" }).eq("id", fila.id); await di("Este non me entrou. Volve mandalo, por favor.");
    }
  };
  (globalThis as any).EdgeRuntime.waitUntil(traballo());
  return Response.json({ ok: true });
});
