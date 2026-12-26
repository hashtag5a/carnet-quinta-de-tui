/* Textos que chegan do servidor en castelán (erros, movementos de puntos, misións, premios) → galego normativo.
   Na base de datos seguen en castelán porque as funcións comparan algúns deles (por exemplo, 'Ruleta diaria').
   gl(texto) devolve o texto en galego, ou o mesmo texto se non está aquí. */
'use strict';
/* Datas á man: moitos navegadores (Chrome entre eles) non traen o galego e poñerían «vie, 25 dic». */
const GL_MESES = ['xaneiro','febreiro','marzo','abril','maio','xuño','xullo','agosto','setembro','outubro','novembro','decembro'];
const GL_DIAS = {Mon:'lun', Tue:'mar', Wed:'mér', Thu:'xov', Fri:'ven', Sat:'sáb', Sun:'dom'};
// «ven, 25 dec», na hora de Madrid
function glDia(d){
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {weekday:'short', day:'numeric', month:'numeric', timeZone:'Europe/Madrid'}).formatToParts(new Date(d)).map(x => [x.type, x.value]));
  return `${GL_DIAS[p.weekday]}, ${p.day} ${GL_MESES[p.month-1].slice(0,3)}`;
}
// «31 de agosto de 2027», a partir de «2027-08-31»
function glDataLonga(d){ const [a, m, n] = String(d).slice(0,10).split('-').map(Number); return `${n} de ${GL_MESES[m-1]} de ${a}`; }
const GL_TXT = {
  // Erros
  'Añade al menos un carnet':'Engade polo menos un carné',
  'Carnet no válido':'Carné non válido',
  'Código de comercio no válido':'Código de comercio non válido',
  'Código de partido no válido':'Código de partido non válido',
  'Código no reconocido':'Código non recoñecido',
  'Demasiadas solicitudes, inténtalo más tarde':'Demasiadas solicitudes, téntao máis tarde',
  'Entre 1 y 20 participaciones':'Entre 1 e 20 participacións',
  'Equipo no válido':'Equipo non válido',
  'Ese QR no es de un carnet':'Ese QR non é dun carné',
  'Este carnet es un regalo: usa su tarjeta regalo':'Este carné é un regalo: usa a súa tarxeta regalo',
  'Este carnet ya lo ha abierto otra persona':'Este carné xa o abriu outra persoa',
  'Este código solo vale durante el partido':'Este código só vale durante o partido',
  'Este enlace ya no vale. Pide uno nuevo a quien te lo pasó':'Esta ligazón xa non vale. Pídelle unha nova a quen cha pasou',
  'Este es tu carnet de titular: se queda en tu móvil':'Este é o teu carné de titular: queda no teu móbil',
  'Este juego no está activo ahora mismo':'Este xogo non está activo agora mesmo',
  'Este pedido ya está cerrado':'Este pedido xa está pechado',
  'Este pedido ya está pagado':'Este pedido xa está pagado',
  'Este pedido ya no está pendiente':'Este pedido xa non está pendente',
  'Este producto no se puede pagar con tarjeta':'Este produto non se pode pagar con tarxeta',
  'Este producto se ha agotado':'Este produto esgotouse',
  'Falta el nombre o los apellidos':'Falta o nome ou os apelidos',
  'Forma de pago no válida':'Forma de pagamento non válida',
  'Inicia sesión':'Inicia sesión',
  'Juego desconocido':'Xogo descoñecido',
  'La lotería de la Quinta es solo para socios con el carnet activo':'A lotería da Quinta é só para socios co carné activo',
  'La porra de este partido ya está cerrada':'A porra deste partido xa está pechada',
  'La venta de lotería está cerrada':'A venda de lotería está pechada',
  'Marca no válida':'Marca non válida',
  'Máximo 10 carnets a la vez':'Máximo 10 carnés á vez',
  'No autorizado':'Non autorizado',
  'No hay partidos del primer equipo en las próximas 4 semanas':'Non hai partidos do primeiro equipo nas próximas 4 semanas',
  'No tienes acceso a la tienda':'Non tes acceso á tenda',
  'No tienes puntos suficientes':'Non tes puntos dabondo',
  'Pedido no encontrado':'Non se atopou o pedido',
  'Producto no disponible':'Produto non dispoñible',
  'Rellena nombre, descuento y email':'Cubre o nome, o desconto e o correo electrónico',
  'Socio no encontrado':'Non se atopou o socio',
  'Solo administradores':'Só administradores',
  'Solo se pueden anular pedidos pendientes':'Só se poden anular pedidos pendentes',
  'Tu carnet no está activo':'O teu carné non está activo',
  'Ya cambiaste de equipo este mes. Podrás cambiar el día 1.':'Xa cambiaches de equipo este mes. Poderás cambiar o día 1.',
  'Ya has sumado puntos en este partido':'Xa sumaches puntos neste partido',
  'Ya has tirado hoy. Vuelve mañana':'Xa tiraches hoxe. Volve mañá',
  'Failed to fetch':'Non hai conexión. Téntao de novo.',
  'Load failed':'Non hai conexión. Téntao de novo.',
  // Movementos de puntos
  '¡Feliz cumpleaños!':'Feliz aniversario!',
  'Ajuste del club':'Axuste do club',
  'Devolución de puntos: pedido anulado':'Devolución de puntos: pedido anulado',
  'Misiones de la semana completas':'Misións da semana completas',
  'Portero':'Porteiro',
  'Puzle del día':'Crebacabezas do día',
  // Misións
  'Ven a un partido en casa y escanea el cartel':'Ven a un partido na casa e escanea o cartel',
  'Haz la porra del primer equipo':'Fai a porra do primeiro equipo',
  // Premios e comercios
  'Regalo semanal':'Regalo semanal',
  'Premio porra':'Premio da porra',
  'Bufanda del Club':'Bufanda do Club',
  'Bufanda o gorra del club':'Bufanda ou gorra do club',
  'Camiseta del club':'Camiseta do club',
  'Renovación gratis de la próxima temporada':'Renovación de balde da próxima tempada',
  'Condiciones especiales para socios (por confirmar)':'Condicións especiais para socios (por confirmar)'
};
const GL_RX = [
  [/^Este premio solo se consigue con (\d+) puntos$/, m => `Este premio só se consegue con ${m[1]} puntos`],
  [/^Has abierto el enlace con tu propia cuenta\. Tiene que abrirlo (.+) en su móvil y entrar con su email$/, m => `Abriches a ligazón coa túa propia conta. Ten que abrila ${m[1]} no seu móbil e entrar co seu correo electrónico`],
  [/^Hoy ya has sumado los puntos de (compra|visita) en (.+)$/, m => `Hoxe xa sumaches os puntos de ${m[1]} en ${m[2]}`],
  [/^No hay ningún carnet con el número (.+)$/, m => `Non hai ningún carné co número ${m[1]}`],
  [/^Primero cobra (.+) en efectivo$/, m => `Primeiro cobra ${m[1]} en efectivo`],
  [/^Bienvenida: te invitó (.+)$/, m => `Benvida: convidoute ${m[1]}`],
  [/^Devolución de puntos \((?:paga|pagó) con tarjeta\): (.+)$/, m => `Devolución de puntos (pagamento con tarxeta): ${gl(m[1])}`],
  [/^Misión: (.+)$/, m => `Misión: ${gl(m[1])}`],
  [/^Tienda: (.+)$/, m => `Tenda: ${gl(m[1])}`],
  [/^Canje: (.+)$/, m => `Troco: ${gl(m[1])}`],
  [/^Gira la ruleta (\d+) días$/, m => `Xira a ruleta ${m[1]} días`],
  [/^Juega a (\d+) juegos distintos$/, m => `Xoga a ${m[1]} xogos distintos`],
  [/^Completa (\d+) puzles del día$/, m => `Completa ${m[1]} crebacabezas do día`],
  [/^Visita (\d+) comercios del club$/, m => `Visita ${m[1]} comercios do club`],
  [/^(\d+) ?% de descuento$/, m => `${m[1]} % de desconto`],
  // Entrada por correo (mensaxes en inglés de Supabase)
  [/you can only request this after (\d+) seconds?/i, m => `Agarda ${m[1]} segundos e pide outro código`],
  [/rate limit/i, () => 'Pedíronse demasiados códigos. Agarda uns minutos e téntao de novo.'],
  [/unable to validate email|email address .* is invalid/i, () => 'Revisa o correo electrónico']
];
function gl(s){
  const t = String(s ?? '');
  if(Object.prototype.hasOwnProperty.call(GL_TXT, t)) return GL_TXT[t];
  for(const [rx, f] of GL_RX){ const m = t.match(rx); if(m) return f(m); }
  return t;
}
