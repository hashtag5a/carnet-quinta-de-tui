/* Juegos en abierto: cualquiera juega OPEN_MAX partidas de cada juego sin carnet y, al acabar,
   reta a otro por WhatsApp o va al enlace del carnet.
   Entrada pública: /jugar/<juego>/?r=<marca> (página con su vista previa para WhatsApp), que salta a #jugar=<juego>-<marca>.
   Para añadir un juego: una entrada en RETOS, otra en GAMES (index.html) y su carpeta en docs/jugar/.
   Usa funciones de index.html ($, S, app, esc, rpc, svg, openGame, closeModal…). */
'use strict';
const OPEN_MAX = 2;
const OPEN = {on:false, game:null, reto:null, mem:{}};
const CARNET_URL = 'https://app.cluber.es/clubs/64a6e5bad24f26c9d03649eaa142aeed9c0910b6/campaigns/6b32bef658b4d771634714';
/* Textos públicos en gallego normativo.
   n: nombre · h: gancho sin reto · u: unidad (una, varias) · max: tope de la marca · di: frase del reto por WhatsApp · ico: icono */
const RETOS = {
  penaltis:{n:'Penaltis', ico:'porteria', max:5, u:['gol','goles'], h:'Cinco penaltis. Vas fallar.',
    di:n=>n===0?'Fallei os cinco penaltis. Os cinco.':n>=5?'Metín os cinco penaltis.':`Metín ${n} de 5 penaltis.`},
  toques:{n:'Toques', ico:'toques', max:3000, u:['toque','toques'], h:'Que non che caia.',
    di:n=>`Dei ${n} ${n===1?'toque':'toques'} sen que me caese o balón.`},
  diana:{n:'Diana', ico:'diana', max:300, u:['punto','puntos'], h:'Trinta segundos. Un balón. E a túa puntería.',
    di:n=>`Fixen ${n} ${n===1?'punto':'puntos'} en 30 segundos.`},
  portero:{n:'Porteiro', ico:'porteria', max:500, u:['parada','paradas'], h:'Hoxe paras ti.',
    di:n=>`Fixen ${n} ${n===1?'parada':'paradas'} antes de que me metesen tres.`},
  regate:{n:'Regate', ico:'regate', max:2000, u:['regate','regates'], h:'Vancha quitar.',
    di:n=>`Fixen ${n} ${n===1?'regate':'regates'} antes de que ma quitasen.`},
  chapas:{n:'Chapas', ico:'chapas', max:200, u:['rival','rivais'], h:'Tira da chapa. Solta. E reza.',
    di:n=>n===0?'Perdín ás chapas á primeira.':n===1?'Gañeille a 1 rival ás chapas.':`Gañeilles a ${n} rivais seguidos ás chapas.`},
  corre:{n:'Corre, que empeza!', ico:'corre', max:900, u:['punto','puntos'], h:'O adestramento empeza. E ti aínda na Catedral.',
    di:n=>`Fixen ${n} ${n===1?'punto':'puntos'} correndo da Catedral ao pavillón.`}
};
/* El valor es el momento de apertura: si es futuro, el juego está programado y se abre solo al llegar la hora */
const openAt = g => (S.settings.juegos_abiertos||{})[g] || 0;
const openSince = g => openAt(g) <= Date.now() ? openAt(g) : 0;
const openAllowed = g => !!RETOS[g] && !!GAMES[g] && gameOn(g) && !!openSince(g);
/* Cada publicación estrena contador: todos vuelven a tener sus partidas */
const openKey = g => 'qt_open_'+g+'_'+openSince(g);
const openUsed = g => Math.max(OPEN.mem[openKey(g)]||0, parseInt(lsGet(openKey(g)),10)||0);
const openLeft = g => Math.max(0, OPEN_MAX-openUsed(g));
const openMark = (g,n) => `${n} ${n===1?RETOS[g].u[0]:RETOS[g].u[1]}`;
function openHit(g, ev){ rpc('open_game_hit',{p_game:g,p_event:ev}).catch(()=>{}); }
/* Cuenta la partida al primer toque, no al abrir */
function openStart(g){ if(!OPEN.on) return; const n=openUsed(g)+1; OPEN.mem[openKey(g)]=n; lsSet(openKey(g), String(n)); openHit(g,'partida'); }

function parseJugar(hash){
  const m=String(hash||'').match(/^#jugar=([a-z]+)(?:-(\d{1,4}))?$/); if(!m||!Object.hasOwn(RETOS,m[1])) return null;
  return {game:m[1], reto:m[2]==null?null:Math.min(+m[2], RETOS[m[1]].max)};
}
function retoUrl(g, n){ return new URL(`jugar/${g}/?r=${n}`, APP_URL).href; }
function retar(g, n){
  if(OPEN.on) openHit(g,'reto');
  window.open('https://wa.me/?text='+encodeURIComponent(`${RETOS[g].di(n)}\n\nA ver ti 👇\n${retoUrl(g,n)}`),'_blank','noopener');
}
function irCarnet(g){ openHit(g,'carnet'); window.open(CARNET_URL,'_blank','noopener'); }
/* Resultado frente a quien te retó */
function retoResult(g, n){
  if(OPEN.reto==null||OPEN.game!==g) return '';
  const r=OPEN.reto; return `<p><b>${n>r?`Retáronte con ${r}. Gañácheslle.`:n===r?`Retáronte con ${r}. Empate.`:`Retáronte con ${r}. Gañouche.`}</b></p>`;
}
const retoBtn = cls => `<button class="${cls||''} full mt" id="gmreto">Retar por WhatsApp</button>`;

/* ---------- pantalla pública ---------- */
async function bootOpen(j){
  const {data}=await sb.from('settings').select('key,value').in('key',['juegos','juegos_abiertos','precios']);
  Object.assign(S.settings, Object.fromEntries((data||[]).map(r=>[r.key,r.value])));
  OPEN.on=true; document.documentElement.lang='gl'; OPEN.game=j.game; OPEN.reto=j.reto;
  openHit(j.game, j.reto==null?'visita':'visita_reto');
  renderOpen();
}
function carnetPitch(){
  const p=(S.settings.precios||{}).individual||15;
  return `<p>Co carné da Quinta xogas todas as que queiras, sumas puntos e gástalos na tenda do club.</p>
    <button class="full" data-carnet>Quero o meu carné · ${esc(p)} €</button>`;
}
function openLogin(){ if(S.user) return location.reload(); OPEN.on=false; renderLogin(); scrollTo(0,0); }
function renderOpen(){
  const g=OPEN.game, R=RETOS[g], ok=openAllowed(g), left=openLeft(g), otros=Object.keys(RETOS).filter(k=>k!==g&&openAllowed(k));
  const head = OPEN.reto!=null ? `<p class="muted" style="margin:0">Retáronte en ${esc(R.n)}</p><h1>${openMark(g,OPEN.reto)}. A ver ti.</h1>` : `<h1>${esc(R.h)}</h1>`;
  app.innerHTML=`<div class="wrap"><div class="hero"><img src="escudo.jpg" alt="Escudo da Quinta de Tui Futsal">${head}</div>
    <div class="box center">${!ok?`<h2>Este xogo está descansando</h2>${otros.length?'<p class="muted">Proba con outro.</p>':carnetPitch()}`
      : left?`<p id="oprec" class="muted" style="margin-top:0"></p><button class="full" id="opgo">Xogar</button><p class="muted small" style="margin-bottom:0">${left===1?'Quédache unha partida':`Tes ${left} partidas`}. Sen carné e sen rexistrarte.</p>`
      : `<h2>Acabouse. Eran ${OPEN_MAX}.</h2>${carnetPitch()}`}</div>
    ${otros.length?`<h3 class="center">${ok&&left?'Ou proba con outro':'Aínda che quedan estes'}</h3><div class="tiles">${otros.map(k=>`<button class="sec tile" data-open="${k}"><span class="ico">${svg(RETOS[k].ico)}</span>${esc(RETOS[k].n)}<span class="muted small" style="font-family:Barlow,sans-serif;margin-top:-6px">${openLeft(k)===1?'1 partida':openLeft(k)?openLeft(k)+' partidas':'Só con carné'}</span></button>`).join('')}</div>`:''}
    <p class="center"><button class="link" onclick="openLogin()">Xa teño carné</button></p></div>`;
  if($('#opgo')) $('#opgo').onclick=()=>openGame(g);
  bindOpen(app,g);
  app.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{ OPEN.game=b.dataset.open; OPEN.reto=null; openHit(OPEN.game,'visita'); renderOpen(); scrollTo(0,0); });
  if(ok&&left) rpc('open_game_info',{p_game:g}).then(i=>{ const el=$('#oprec'); if(!el||OPEN.game!==g||!i||!i.partidas) return;
    el.textContent = g==='penaltis'&&i.record<5 ? `Os socios tentárono ${i.partidas} veces. Ninguén meteu os cinco.` : `O récord dos socios: ${openMark(g,i.record)}.`; }).catch(()=>{});
}
function bindOpen(root, g){ root.querySelectorAll('[data-carnet]').forEach(b=>b.onclick=()=>irCarnet(g)); }
/* Tarjeta final de una partida sin carnet */
function openEnd(o, g, n){
  const left=openLeft(g); openHit(g,'final');
  o.innerHTML=`<div class="gmcard"><div class="big">${n}</div><p style="margin:0 0 6px">${n===1?RETOS[g].u[0]:RETOS[g].u[1]}${g==='penaltis'?' de 5':''}</p>${retoResult(g,n)}
    ${left?`${retoBtn()}<button class="sec full mt" id="gmagain">${left===1?'Quédame unha. Outra vez':'Outra vez'}</button><button class="link mt" data-carnet>Quero o meu carné</button>`
      :`<p><b>Acabouse. Eran ${OPEN_MAX}.</b></p>${carnetPitch()}${retoBtn('sec')}<button class="link mt" id="gmclose">Pechar</button>`}</div>`;
  o.hidden=false; bindOpen(o,g); $('#gmreto').onclick=()=>retar(g,n);
  if($('#gmagain')) $('#gmagain').onclick=()=>{ closeModal(); renderOpen(); openGame(g); };
  if($('#gmclose')) $('#gmclose').onclick=()=>closeModal();
  renderOpen();
}

/* ---------- Gestión → Juegos: publicar en abierto ----------
   settings.juegos_abiertos = {juego: momento de apertura en ms (futuro = programado), o false}. Publicar enciende también el juego en el carnet. */
function flashText(g){ return `${RETOS[g].h}\n\nTes dúas partidas. Sen carné e sen rexistrarte 👇\n${new URL(`jugar/${g}/`, APP_URL).href}\n\n#EuSonDeAQuinta`; }
function flash(g){ window.open('https://wa.me/?text='+encodeURIComponent(flashText(g)),'_blank','noopener'); }
async function setOpen(games, on){
  const {data,error:e0}=await sb.from('settings').select('key,value').in('key',['juegos','juegos_abiertos']); if(e0) throw e0;
  const get=k=>((data||[]).find(r=>r.key===k)||{}).value||{}, ab={...get('juegos_abiertos')}, ju={...get('juegos')}, now=Date.now();
  games.forEach(g=>{ ab[g]=on?now:false; if(on) ju[g]=true; });
  if(on){ const {error}=await sb.from('settings').upsert({key:'juegos',value:ju}); if(error) throw error; S.settings.juegos=ju; }
  const {error}=await sb.from('settings').upsert({key:'juegos_abiertos',value:ab}); if(error) throw error;
  S.settings.juegos_abiertos=ab;
}
async function aAbiertos(b){
  const ks=Object.keys(RETOS).filter(k=>GAMES[k]&&b.querySelector(`[data-slot="${k}"]`)); if(!ks.length) return;
  const T=await rpc('admin_open_games').catch(()=>null)||{}, v=(k,e)=>(T[k]||{})[e]||0;
  const act=fn=>guard(async()=>{ await fn(); await aJuegos(b); });
  ks.forEach(k=>{ const on=openAllowed(k), prox=openAt(k)>Date.now(), el=b.querySelector(`[data-slot="${k}"]`);
    el.innerHTML=`<div class="row" style="margin-top:8px;flex-wrap:wrap"><button class="${on?'sec':''}" style="min-height:40px;padding:8px 12px;font-size:.88rem" data-pub="${k}">${on?'Pechar ao público':'Publicar en aberto'}</button>${on?`<button style="min-height:40px;padding:8px 12px;font-size:.88rem" data-flash="${k}">Mandar polo WhatsApp</button>`:''}</div>
      ${on?`<p class="small" style="margin:8px 0 0"><span class="tag activo">EN ABERTO</span> <button class="link" data-link="${k}">Copiar ligazón</button></p>`:''}
      ${prox?`<p class="small" style="margin:8px 0 0"><span class="tag pendiente">PROGRAMADO</span> Ábrese só: ${fmtDate(openAt(k))}, ${fmtTime(openAt(k))} <button class="link" data-cancel="${k}">Cancelar</button></p>`:''}
      ${T[k]?`<p class="muted small" style="margin:6px 0 0">${v(k,'visita')+v(k,'visita_reto')} visitas (${v(k,'visita_reto')} por un reto) · ${v(k,'partida')} partidas · ${v(k,'reto')} retos · ${v(k,'carnet')} clics ao carné</p>`:''}`; });
  b.querySelector('.box').insertAdjacentHTML('beforeend',`<div class="mt"><h3>En aberto</h3><p class="muted small">Quen abre a ligazón xoga ${OPEN_MAX} partidas sen carné. Ao acabar pode retar por WhatsApp e ve a ligazón ao carné. Cada vez que publicas un xogo, todos volven ter ${OPEN_MAX} partidas.</p>
    <div class="row"><button id="puball">Publicar todos</button><button class="sec" id="pubnone">Pechar todos</button></div></div>`);
  b.querySelectorAll('[data-pub]').forEach(x=>x.onclick=()=>{ const k=x.dataset.pub, on=!openAllowed(k); act(async()=>{ await setOpen([k],on); toast(RETOS[k].n+(on?' publicado en aberto':' pechado ao público')); }); });
  b.querySelectorAll('[data-cancel]').forEach(x=>x.onclick=()=>act(async()=>{ await setOpen([x.dataset.cancel],false); toast('Apertura cancelada'); }));
  b.querySelectorAll('[data-flash]').forEach(x=>x.onclick=()=>flash(x.dataset.flash));
  b.querySelectorAll('[data-link]').forEach(x=>x.onclick=()=>copy(new URL(`jugar/${x.dataset.link}/`,APP_URL).href));
  $('#puball').onclick=()=>act(async()=>{ await setOpen(ks,true); toast('Todos publicados en aberto'); });
  $('#pubnone').onclick=()=>act(async()=>{ await setOpen(ks,false); toast('Todos pechados ao público'); });
}
