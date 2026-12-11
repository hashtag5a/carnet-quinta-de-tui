// Dibujos que cobran vida: mira el dibujo con la IA gratuita de Google (Gemini) y devuelve su "mundo".
// Necesita el secreto GEMINI_API_KEY (clave gratuita de Google AI Studio). Opcional: GEMINI_MODEL.
// Solo se envía el dibujo (sin nombre ni datos del niño). Solo pueden usarla socios con carnet activo.
import { createClient } from "npm:@supabase/supabase-js@2";

const PROMPT = "Eres el motor de una app que anima dibujos de niños de un club de fútbol sala. Mira el dibujo y decide en qué mundo y con qué movimiento debe cobrar vida lo que hay dibujado.\nResponde SOLO con un objeto JSON, sin texto alrededor:\n{\"que\":\"frase corta en español de lo que ves, máximo 6 palabras\",\"fondo\":\"uno de pista|nieve|agua|playa|cielo|espacio|campo|bosque|ciudad|fiesta|noche\",\"mov\":\"uno de corre|desliza|nada|vuela|rueda|salta|galopa|baila|flota\",\"part\":\"uno de ninguna|nieve|burbujas|estrellas|hojas|lluvia|confeti|notas\",\"rotulo\":\"onomatopeya corta en mayúsculas con signos de exclamación, máximo 10 letras\"}\nGuía: fútbol o jugador -> pista+corre; esquí o trineo -> nieve+desliza; nadar, barco, pez -> agua+nada; avión, pájaro, superhéroe, cohete -> cielo o espacio + vuela; coche, bici, moto, tren, patinete -> ciudad o campo + rueda; perro, gato, caballo u otro animal de patas -> campo + galopa; baile, música, cumpleaños -> fiesta + baila; astronauta, planeta -> espacio + flota; playa, castillo de arena -> playa + salta. Si no está claro, campo + salta.";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return json({ error: "Entra con tu carnet" }, 401);
    const { count } = await sb.from("members").select("id", { count: "exact", head: true }).eq("owner_id", user.id).eq("status", "activo");
    if (!count) return json({ error: "Carnet no activo" }, 403);
    const { imagen } = await req.json();
    if (typeof imagen !== "string" || imagen.length > 1_500_000) return json({ error: "Imagen no válida" }, 400);
    const key = Deno.env.get("GEMINI_API_KEY"); if (!key) return json({ error: "Falta la clave" }, 503);
    const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.5-flash-lite";
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: "image/jpeg", data: imagen } }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2, maxOutputTokens: 200 },
      }),
    });
    if (!r.ok) return json({ error: "La IA no responde" }, 502);
    const out = await r.json();
    const txt = out?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
    const m = JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1));
    return json({ que: m.que, fondo: m.fondo, mov: m.mov, part: m.part, rotulo: m.rotulo });
  } catch (_e) {
    return json({ error: "No se pudo interpretar" }, 500);
  }
});
