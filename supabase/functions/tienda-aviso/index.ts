// Aviso por Telegram (mismo bot y grupo que telegram-aviso) cada vez que alguien compra en la tienda del carnet,
// cuando elige cómo pagar y cuando ya está pagado. Lo lanza el trigger redemption_aviso con {id}.
// Botones: WhatsApp al comprador (con el enlace de su pedido para elegir tarjeta o efectivo), WhatsApp al entrenador
// de su equipo (Futgal) y Gestión → Tienda. No repite: guarda el último estado avisado en redemptions.aviso_estado.
import { createClient } from "jsr:@supabase/supabase-js@2";
const APP = "https://hashtag5a.github.io/carnet-quinta-de-tui/";
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const eur = (n: unknown) => (Math.round(+(n as number) * 100) / 100).toFixed(2).replace(".", ",").replace(",00", "") + " €";
const wa = (tel: string | null, txt: string) => {
  let d = String(tel || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 9) d = "34" + d;
  return "https://wa.me/" + (d.length >= 11 ? d : "") + "?text=" + encodeURIComponent(txt);
};

Deno.serve(async (req) => {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  if (!token) return Response.json({ ok: false, reason: "falta TELEGRAM_BOT_TOKEN" });
  const { id } = await req.json().catch(() => ({}));
  if (!id) return Response.json({ ok: false, reason: "falta id" });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: o, error } = await sb.rpc("order_info", { p_id: id });
  if (error || !o) return Response.json({ ok: false, reason: error?.message || "pedido no encontrado" });
  if (o.status !== "pendiente") return Response.json({ ok: true, skip: "cerrado" });
  const estado = `${o.pay_method || "-"}|${o.paid ? "pagado" : "debe"}`;
  if (o.aviso_estado === estado) return Response.json({ ok: true, skip: "ya avisado" });
  const { data: tgRow } = await sb.from("panel_docs").select("data").eq("col", "mails").eq("id", "_telegram").maybeSingle();
  const chat = (tgRow?.data as any)?.chat_id;
  if (!chat) return Response.json({ ok: false, reason: "sin grupo de Telegram" });

  const nuevo = !o.aviso_estado;
  const eq = o.equipo || null;
  const quien = eq?.jugador && eq.jugador !== o.socio ? `${o.socio} (familia de ${eq.jugador})` : o.socio;
  const pago = o.paid ? (+o.euros ? `Pagada${o.pay_method === "tarjeta" ? " con tarjeta" : ""}` : "Sin nada que pagar (puntos)")
    : o.pay_method === "tarjeta" ? `Pagará ${eur(o.euros)} con tarjeta (Cluber)`
    : o.pay_method === "efectivo" ? `Pagará ${eur(o.euros)} en efectivo en el pabellón`
    : `${eur(o.euros)}: aún no ha elegido tarjeta o efectivo`;
  const titulo = nuevo ? `🛍️ <b>Nueva compra en la tienda del carnet</b>`
    : o.paid ? `✅ <b>${esc(o.nombre)} ya ha pagado</b>`
    : o.pay_method === "tarjeta" ? `💳 <b>${esc(o.nombre)} pagará con tarjeta</b>`
    : `💶 <b>${esc(o.nombre)} pagará en efectivo</b>`;
  const txt = [
    titulo,
    `<b>${esc(o.prize)}</b>\n${esc(quien)} · socio nº ${o.member_no}`,
    eq ? `Equipo: <b>${esc(eq.categoria)}</b>${eq.fuente === "futgal" ? " (Futgal)" : " (equipo que sigue en la app; no aparece en Futgal)"}` : "Equipo: no lo encuentro en Futgal",
    pago,
    o.telefono ? "" : "⚠️ No tengo su teléfono: al pulsar WhatsApp elige tú el contacto.",
  ].filter(Boolean).join("\n\n");

  const pedido = `${APP}pedido/?t=${o.token}`;
  const msgComprador = o.paid
    ? `¡Hola! Soy Javi, de A Quinta 👋\n\nLo de ${o.nombre} (${o.prize}) ya está pagado 🧣\n\nSe lo damos en el pabellón cualquier día de entrenamiento. Solo tiene que enseñar el carnet.\n\n#EuSonDeAQuinta`
    : `¡Hola! Soy Javi, de A Quinta 👋\n\n${o.nombre} ya tiene apartado su pedido: ${o.prize} 🧣\nCon el carnet #EuSonDeAQuinta le sale a ${eur(o.price_eur ?? o.euros)}${o.price_public ? ` (sin carnet cuesta ${eur(o.price_public)})` : ""}.\n\nElige aquí cómo pagarlo, con tarjeta o en efectivo:\n${pedido}\n\nSe lo damos en el pabellón cualquier día de entrenamiento.`;
  const coach = (eq?.entrenadores || []).find((c: any) => c.telefono) || (eq?.entrenadores || [])[0] || null;
  const cobro = o.paid ? "Ya está pagada, no tienes que cobrar nada" : o.pay_method === "tarjeta" ? "La paga con tarjeta: no le cobres. Si al escanear su carnet sale «pendiente de pago», no se la des todavía" : `Cóbrale ${eur(o.euros)} en efectivo`;
  const msgCoach = `Hola${coach?.nombre ? ", " + coach.nombre : ""} 👋 ${o.socio}${eq?.jugador && eq.jugador !== o.socio ? ` (familia de ${eq.jugador})` : ""}${eq ? `, de ${eq.categoria},` : ""} ha comprado: ${o.prize} 🧣\n\n${cobro} y entrégasela en el próximo entrenamiento, por favor.\n\nEscanea su carnet en el panel (Tienda) y verás si está pagada.`;
  const kb: any[] = [[{ text: `WhatsApp a ${o.nombre}`, url: wa(o.telefono, msgComprador) }]];
  kb.push([{ text: coach ? `WhatsApp al entrenador${coach.nombre ? " (" + coach.nombre + ")" : ""}` : "WhatsApp al entrenador (elige contacto)", url: wa(coach?.telefono || null, msgCoach) }]);
  kb.push([{ text: "Abrir Gestión → Tienda", url: APP + "#tienda" }]);
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text: txt, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: { inline_keyboard: kb } }),
  }).then((r) => r.json());
  if (!r.ok) return Response.json({ ok: false, reason: r.description });
  await sb.from("redemptions").update({ aviso_estado: estado }).eq("id", id);
  return Response.json({ ok: true, estado });
});
