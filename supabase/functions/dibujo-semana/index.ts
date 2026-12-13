// El dibujo de la semana (para redes del club).
// accion "elegir"  (pg_cron, lunes por la mañana): elige al azar un dibujo que la familia deja usar (share_ok),
//                  sin repetir, y deja una copia temporal en el bucket público «semana» para que Higgsfield la lea.
// accion "avisar"  (cuando el vídeo ya está hecho): manda el vídeo por Telegram al grupo del club y borra la copia.
// El vídeo lo hace cada lunes una tarea programada de Claude con la cuenta de Higgsfield del club, que escribe video_url.
// No se envía ni se guarda el nombre del niño: solo el dibujo.
import { createClient } from "jsr:@supabase/supabase-js@2";
const esc = (s: string) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { accion } = await req.json().catch(() => ({ accion: "" }));

  if (accion === "elegir") {
    // copias viejas que se quedaron sin vídeo, fuera
    const { data: viejas } = await sb.from("dibujos_semana").select("id,copia").lt("created_at", new Date(Date.now() - 8 * 86400e3).toISOString()).not("copia", "is", null);
    for (const v of viejas || []) { await sb.storage.from("semana").remove([v.copia]); await sb.from("dibujos_semana").update({ copia: null }).eq("id", v.id); }
    // una vez por semana como mucho
    const { data: reciente } = await sb.from("dibujos_semana").select("id").gt("created_at", new Date(Date.now() - 6 * 86400e3).toISOString()).limit(1);
    if (reciente?.length) return Response.json({ ok: true, hecho: false, motivo: "ya hay dibujo esta semana" });
    let { data: lista } = await sb.from("dibujos").select("id,path,mundo").eq("share_ok", true).is("semana_at", null).limit(500);
    if (!lista?.length) { // todos usados: se vuelve a empezar por los más antiguos
      ({ data: lista } = await sb.from("dibujos").select("id,path,mundo").eq("share_ok", true).order("semana_at", { ascending: true }).limit(20));
    }
    if (!lista?.length) return Response.json({ ok: true, hecho: false, motivo: "no hay dibujos que se puedan usar" });
    const d = lista[Math.floor(Math.random() * lista.length)];
    const { data: f, error: e1 } = await sb.storage.from("dibujos").download(d.path);
    if (e1 || !f) return Response.json({ ok: false, motivo: "no se pudo leer el dibujo" });
    const nombre = `${crypto.randomUUID()}.${d.path.endsWith(".png") ? "png" : "jpg"}`;
    const { error: e2 } = await sb.storage.from("semana").upload(nombre, f, { contentType: f.type || "image/jpeg" });
    if (e2) return Response.json({ ok: false, motivo: e2.message });
    const imagen_url = sb.storage.from("semana").getPublicUrl(nombre).data.publicUrl;
    const m = (d.mundo || {}) as Record<string, unknown>;
    await sb.from("dibujos_semana").insert({ dibujo_id: d.id, copia: nombre, imagen_url, que: m.que || null, mundo: m });
    await sb.from("dibujos").update({ semana_at: new Date().toISOString() }).eq("id", d.id);
    return Response.json({ ok: true, hecho: true });
  }

  if (accion === "avisar") {
    const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
    if (!token) return Response.json({ ok: false, motivo: "falta TELEGRAM_BOT_TOKEN" });
    const { data: tg } = await sb.from("panel_docs").select("data").eq("col", "mails").eq("id", "_telegram").maybeSingle();
    const chat = (tg?.data as any)?.chat_id;
    if (!chat) return Response.json({ ok: false, motivo: "sin grupo de Telegram" });
    const { data: filas } = await sb.from("dibujos_semana").select("*").not("video_url", "is", null).is("avisado_at", null);
    let enviados = 0;
    for (const f of filas || []) {
      const texto = [
        "🎨 <b>Ya está el vídeo del dibujo de la semana para publicar.</b>",
        f.que ? "Es " + esc(String(f.que)) + "." : "",
        "Texto para redes:\n<i>Este dibujo estaba en una nevera. Ahora está aquí. #EuSonDeAQuinta</i>",
        `<a href="${f.video_url}">Descargar el vídeo</a>`,
      ].filter(Boolean).join("\n\n");
      let r = await fetch(`https://api.telegram.org/bot${token}/sendVideo`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat, video: f.video_url, caption: texto, parse_mode: "HTML", supports_streaming: true }) }).then((r) => r.json());
      if (!r.ok) r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat, text: texto, parse_mode: "HTML" }) }).then((r) => r.json());
      if (!r.ok) continue;
      await sb.from("dibujos_semana").update({ avisado_at: new Date().toISOString() }).eq("id", f.id);
      if (f.copia) await sb.storage.from("semana").remove([f.copia]);
      enviados++;
    }
    return Response.json({ ok: true, enviados });
  }
  return Response.json({ ok: false, motivo: "accion desconocida" }, { status: 400 });
});
