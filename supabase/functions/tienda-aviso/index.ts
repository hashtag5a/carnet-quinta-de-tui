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
  const pago = o.paid ? (+o.euros ? `Pagada${o.pay_method === "tarjeta" ? " con tarxeta" : ""}` : "Sen nada que pagar (puntos)")
    : o.pay_method === "tarjeta" ? `Pagará ${eur(o.euros)} con tarxeta (Cluber)`
    : o.pay_method === "efectivo" ? `Pagará ${eur(o.euros)} en efectivo no pavillón`
    : `${eur(o.euros)}: aínda non escolleu tarxeta ou efectivo`;
  const titulo = nuevo ? `🛍️ <b>Nova compra na tenda do carné</b>`
    : o.paid ? `✅ <b>${esc(o.nombre)} xa pagou</b>`
    : o.pay_method === "tarjeta" ? `💳 <b>${esc(o.nombre)} pagará con tarxeta</b>`
    : `💶 <b>${esc(o.nombre)} pagará en efectivo</b>`;
  const txt = [
    titulo,
    `<b>${esc(o.prize)}</b>\n${esc(quien)} · socio nº ${o.member_no}`,
    eq ? `Equipo: <b>${esc(eq.categoria)}</b>${eq.fuente === "futgal" ? " (Futgal)" : " (equipo que segue na app; non aparece en Futgal)"}` : "Equipo: non o atopo en Futgal",
    pago,
    o.telefono ? "" : "⚠️ Non teño o seu teléfono: ao premer WhatsApp escolle ti o contacto.",
  ].filter(Boolean).join("\n\n");

  const pedido = `${APP}pedido/?t=${o.token}`;
  const msgComprador = o.paid
    ? `Ola! Son Javi, da Quinta 👋\n\nO pedido de ${o.nombre} (${o.prize}) xa está pagado 🧣\n\nDámosllo no pavillón calquera día de adestramento. Só ten que ensinar o carné.\n\n#EuSonDeAQuinta`
    : `Ola! Son Javi, da Quinta 👋\n\n${o.nombre} xa ten reservado o seu pedido: ${o.prize} 🧣\nCo carné #EuSonDeAQuinta sáelle a ${eur(o.price_eur ?? o.euros)}${o.price_public ? ` (sen carné custa ${eur(o.price_public)})` : ""}.\n\nEscolle aquí como pagalo, con tarxeta ou en efectivo:\n${pedido}\n\nDámosllo no pavillón calquera día de adestramento.`;
  const coach = (eq?.entrenadores || []).find((c: any) => c.telefono) || (eq?.entrenadores || [])[0] || null;
  const cobro = o.paid ? "Xa está pagado, non tes que cobrar nada" : o.pay_method === "tarjeta" ? "Págao con tarxeta: non lle cobres. Se ao escanear o seu carné sae «pendente de pagamento», non llo deas aínda" : `Cóbralle ${eur(o.euros)} en efectivo`;
  const msgCoach = `Ola${coach?.nombre ? ", " + coach.nombre : ""} 👋 ${o.socio}${eq?.jugador && eq.jugador !== o.socio ? ` (familia de ${eq.jugador})` : ""}${eq ? `, de ${eq.categoria},` : ""} mercou: ${o.prize} 🧣\n\n${cobro} e entrégallo no próximo adestramento, por favor.\n\nEscanea o seu carné no panel (Tienda) e verás se está pagado.`;
  const kb: any[] = [[{ text: `WhatsApp a ${o.nombre}`, url: wa(o.telefono, msgComprador) }]];
  kb.push([{ text: coach ? `WhatsApp ao adestrador${coach.nombre ? " (" + coach.nombre + ")" : ""}` : "WhatsApp ao adestrador (escolle contacto)", url: wa(coach?.telefono || null, msgCoach) }]);
  kb.push([{ text: "Abrir Xestión → Tenda", url: APP + "#tienda" }]);
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text: txt, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: { inline_keyboard: kb } }),
  }).then((r) => r.json());
  if (!r.ok) return Response.json({ ok: false, reason: r.description });
  await sb.from("redemptions").update({ aviso_estado: estado }).eq("id", id);
  return Response.json({ ok: true, estado });
});
