/* Juegos en abierto: cualquiera juega OPEN_MAX partidas de cada juego sin carnet y, al acabar,
   reta a otro por WhatsApp o va al enlace del carnet.
   Entrada pública: /jugar/<juego>/?r=<marca> (página con su vista previa para WhatsApp), que salta a #jugar=<juego>-<marca>.
   Para añadir un juego: una entrada en RETOS, otra en GAMES (index.html) y su carpeta en docs/jugar/.
   Usa funciones de index.html ($, S, app, esc, rpc, svg, openGame, closeModal…). */
'use strict';
const OPEN_MAX = 2;
const OPEN = {on:false, game:null, reto:null, mem:{}};
const CARNET_URL = 'https://app.cluber.es/clubs/64a6e5bad24f26c9d03649eaa142aeed9c0910b6/campaigns/6b17e1f0033ec344425020';
/* h: gancho sin reto · u: unidad (una, varias) · max: tope de la marca · di: frase del reto por WhatsApp · ico: icono */
const RETOS = {
  penaltis:{ico:'porteria', max:5, u:['gol','goles'], h:'Cinco penaltis. Vas a fallar.',
    di:n=>n===0?'He fallado los cinco penaltis. Los cinco.':n>=5?'He metido los cinco penaltis.':`He metido ${n} de 5 penaltis.`},
  toques:{ico:'toques', max:3000, u:['toque','toques'], h:'Que no se te caiga.',
    di:n=>`He dado ${n} ${n===1?'toque':'toques'} sin que se me caiga el balón.`},
  diana:{ico:'diana', max:300, u:['punto','puntos'], h:'Treinta segundos. Un balón. Y tu puntería.',
    di:n=>`He hecho ${n} ${n===1?'punto':'puntos'} en 30 segundos.`},
  portero:{ico:'porteria', max:500, u:['parada','paradas'], h:'Hoy te pones tú de portero.',
    di:n=>`He hecho ${n} ${n===1?'parada':'paradas'} antes de que me metieran tres.`},
  regate:{ico:'regate', max:2000, u:['regate','regates'], h:'Te la van a quitar.',
    di:n=>`He hecho ${n} ${n===1?'regate':'regates'} antes de que me la quitaran.`},
  chapas:{ico:'juegos', max:200, u:['rival','rivales'], h:'Tira de la chapa. Suelta. Y reza.',
    di:n=>n===0?'He perdido a las chapas a la primera.':`He ganado a ${n} ${n===1?'rival':'rivales seguidos'} a las chapas.`}
};
const openAllowed = g => !!RETOS[g] && !!GAMES[g] && gameOn(g) && (S.settings.juegos_abiertos||{})[g] !== false;
const openUsed = g => Math.max(OPEN.mem[g]||0, parseInt(lsGet('qt_open_'+g),10)||0);
const openLeft = g => Math.max(0, OPEN_MAX-openUsed(g));
const openMark = (g,n) => `${n} ${n===1?RETOS[g].u[0]:RETOS[g].u[1]}`;
function openHit(g, ev){ rpc('open_game_hit',{p_game:g,p_event:ev}).catch(()=>{}); }
/* Cuenta la partida al primer toque, no al abrir */
function openStart(g){ if(!OPEN.on) return; const n=openUsed(g)+1; OPEN.mem[g]=n; lsSet('qt_open_'+g, String(n)); openHit(g,'partida'); }

function parseJugar(hash){
  const m=String(hash||'').match(/^#jugar=([a-z]+)(?:-(\d{1,4}))?$/); if(!m||!Object.hasOwn(RETOS,m[1])) return null;
  return {game:m[1], reto:m[2]==null?null:Math.min(+m[2], RETOS[m[1]].max)};
}
function retoUrl(g, n){ return new URL(`jugar/${g}/?r=${n}`, APP_URL).href; }
function retar(g, n){
  if(OPEN.on) openHit(g,'reto');
  window.open('https://wa.me/?text='+encodeURIComponent(`${RETOS[g].di(n)}\n\nA ver tú 👇\n${retoUrl(g,n)}`),'_blank','noopener');
}
function irCarnet(g){ openHit(g,'carnet'); window.open(CARNET_URL,'_blank','noopener'); }
/* Resultado frente a quien te retó */
function retoResult(g, n){
  if(OPEN.reto==null||OPEN.game!==g) return '';
  const r=OPEN.reto; return `<p><b>${n>r?`Te retaron con ${r}. Le has ganado.`:n===r?`Te retaron con ${r}. Empate.`:`Te retaron con ${r}. Te ha ganado.`}</b></p>`;
}
const retoBtn = cls => `<button class="${cls||''} full mt" id="gmreto">Retar por WhatsApp</button>`;

/* ---------- pantalla pública ---------- */
async function bootOpen(j){
  const {data}=await sb.from('settings').select('key,value').in('key',['juegos','juegos_abiertos','precios']);
  Object.assign(S.settings, Object.fromEntries((data||[]).map(r=>[r.key,r.value])));
  OPEN.on=true; OPEN.game=j.game; OPEN.reto=j.reto;
  openHit(j.game, j.reto==null?'visita':'visita_reto');
  renderOpen();
}
function carnetPitch(){
  const p=(S.settings.precios||{}).individual||15;
  return `<p>Con el carnet de la Quinta juegas todas las que quieras, sumas puntos y los gastas en la tienda del club.</p>
    <button class="full" data-carnet>Quiero mi carnet · ${esc(p)} €</button>`;
}
function openLogin(){ if(S.user) return location.reload(); OPEN.on=false; renderLogin(); scrollTo(0,0); }
function renderOpen(){
  const g=OPEN.game, R=RETOS[g], ok=openAllowed(g), left=openLeft(g), otros=Object.keys(RETOS).filter(k=>k!==g&&openAllowed(k));
  const head = OPEN.reto!=null ? `<p class="muted" style="margin:0">Te han retado en ${esc(GAMES[g]?GAMES[g].name:g)}</p><h1>${openMark(g,OPEN.reto)}. A ver tú.</h1>` : `<h1>${esc(R.h)}</h1>`;
  app.innerHTML=`<div class="wrap"><div class="hero"><img src="escudo.jpg" alt="Escudo de A Quinta de Tui Futsal">${head}</div>
    <div class="box center">${!ok?`<h2>Este juego está descansando</h2><p class="muted">Prueba con otro.</p>`
      : left?`<p id="oprec" class="muted" style="margin-top:0"></p><button class="full" id="opgo">Jugar</button><p class="muted small" style="margin-bottom:0">${left===1?'Te queda una partida':`Tienes ${left} partidas`}. Sin carnet y sin registrarte.</p>`
      : `<h2>Se acabó. Eran ${OPEN_MAX}.</h2>${carnetPitch()}`}</div>
    ${otros.length?`<h3 class="center">${ok&&left?'O prueba con otro':'Todavía te quedan estos'}</h3><div class="tiles">${otros.map(k=>`<button class="sec tile" data-open="${k}"><span class="ico">${svg(RETOS[k].ico)}</span>${esc(GAMES[k].name)}<span class="muted small" style="font-family:Barlow,sans-serif;margin-top:-6px">${openLeft(k)===1?'1 partida':openLeft(k)?openLeft(k)+' partidas':'Solo con carnet'}</span></button>`).join('')}</div>`:''}
    <p class="center"><button class="link" onclick="openLogin()">Ya tengo carnet</button></p></div>`;
  if($('#opgo')) $('#opgo').onclick=()=>openGame(g);
  bindOpen(app,g);
  app.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{ OPEN.game=b.dataset.open; OPEN.reto=null; openHit(OPEN.game,'visita'); renderOpen(); scrollTo(0,0); });
  if(ok&&left) rpc('open_game_info',{p_game:g}).then(i=>{ const el=$('#oprec'); if(!el||OPEN.game!==g||!i||!i.partidas) return;
    el.textContent = g==='penaltis'&&i.record<5 ? `Los socios lo han intentado ${i.partidas} veces. Nadie ha metido los cinco.` : `El récord de los socios: ${openMark(g,i.record)}.`; }).catch(()=>{});
}
function bindOpen(root, g){ root.querySelectorAll('[data-carnet]').forEach(b=>b.onclick=()=>irCarnet(g)); }
/* Tarjeta final de una partida sin carnet */
function openEnd(o, g, n){
  const left=openLeft(g); openHit(g,'final');
  o.innerHTML=`<div class="gmcard"><div class="big">${n}</div><p style="margin:0 0 6px">${n===1?RETOS[g].u[0]:RETOS[g].u[1]}${g==='penaltis'?' de 5':''}</p>${retoResult(g,n)}
    ${left?`${retoBtn()}<button class="sec full mt" id="gmagain">${left===1?'Me queda una. Otra vez':'Otra vez'}</button><button class="link mt" data-carnet>Quiero mi carnet</button>`
      :`<p><b>Se acabó. Eran ${OPEN_MAX}.</b></p>${carnetPitch()}${retoBtn('sec')}<button class="link mt" id="gmclose">Cerrar</button>`}</div>`;
  o.hidden=false; bindOpen(o,g); $('#gmreto').onclick=()=>retar(g,n);
  if($('#gmagain')) $('#gmagain').onclick=()=>{ closeModal(); renderOpen(); openGame(g); };
  if($('#gmclose')) $('#gmclose').onclick=()=>closeModal();
  renderOpen();
}

/* ---------- Gestión → Juegos: qué está pasando con los juegos en abierto ---------- */
async function aAbiertos(b){
  const abiertos=()=>S.settings.juegos_abiertos||{}, ks=Object.keys(RETOS).filter(k=>GAMES[k]);
  const T=await rpc('admin_open_games').catch(()=>null)||{};
  const v=(k,e)=>(T[k]||{})[e]||0;
  b.insertAdjacentHTML('beforeend',`<div class="box"><h3>Juegos sin carnet</h3><p class="muted small">Quien abre el enlace juega ${OPEN_MAX} partidas y después ve cómo conseguir el carnet. El juego tiene que estar activo arriba.</p>
    <ul class="list">${ks.map(k=>`<li><div class="grow"><b>${esc(GAMES[k].name)}</b><div class="muted small">${v(k,'visita')+v(k,'visita_reto')} visitas (${v(k,'visita_reto')} por un reto) · ${v(k,'partida')} partidas · ${v(k,'reto')} retos enviados · ${v(k,'carnet')} clics al carnet</div>
      <button class="link" onclick="copy('${esc(new URL('jugar/'+k+'/',APP_URL).href)}')">Copiar enlace</button></div><label class="switch"><input type="checkbox" data-ab="${k}" ${abiertos()[k]!==false?'checked':''} aria-label="${esc(GAMES[k].name)} sin carnet"><span></span></label></li>`).join('')}</ul></div>`);
  b.querySelectorAll('[data-ab]').forEach(x=>x.onchange=()=>guard(async()=>{
    const val=Object.assign({}, abiertos(), {[x.dataset.ab]:x.checked});
    const {error}=await sb.from('settings').upsert({key:'juegos_abiertos',value:val}); if(error){ x.checked=!x.checked; throw error; }
    S.settings.juegos_abiertos=val; toast('Guardado');
  }));
}
