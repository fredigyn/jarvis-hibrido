// Ponte entre o avatar (orbe) e o rosto holografico (rosto-holo/index.html, dentro de um iframe).
// Mantem o mesmo contrato do antigo rosto-3d.js: window.__rostoModo, transicao orbe <-> rosto, duplo clique e posicao do sintetizador.
(function(){
const palco = document.getElementById('palco');
const cena = document.getElementById('cena');       // iframe do rosto holografico
const orbCv = document.getElementById('c');         // canvas do orbe: fica oculto enquanto o rosto esta ativo
const HOLO_URL = 'rosto-holo/index.html?embed';
const DUR_IN = 2500, DUR_OUT = 1000;                // ms: holograma se forma / se desfaz

let holoPronto = false, rostoVisivel = false, estado = 'orb', aguardaOrb = false, trans = null, musicaAtiva = false;
let modoDesejado = 'repouso';                       // o orbe diz se quer 'normal' (rosto) ou 'repouso' (bola)
const ultimo = {};                                  // ultimas mensagens, reenviadas quando o rosto terminar de carregar

function enviar(cmd, v){
  try { cena.contentWindow.postMessage({ __jarvis: 1, cmd, v }, '*'); } catch (e) {}
}
function mostrarRosto(v){
  rostoVisivel = v;
  palco.style.display = v ? 'block' : 'none';
  cena.style.opacity = v ? 1 : 0;
  if (!v) { orbCv.style.visibility = ''; orbCv.style.opacity = ''; }
}

// carrega o rosto um instante depois da abertura (o arquivo do modelo e grande) e so desenha quando aparece
addEventListener('load', () => setTimeout(() => { cena.src = HOLO_URL; }, 1500));

window.__rostoModo = m => { modoDesejado = (m === 'normal') ? 'normal' : 'repouso'; };

function entrar(){
  estado = 'paraRosto';
  trans = { tipo: 'in', t0: performance.now() };
  mostrarRosto(true);
  ['state', 'coberto'].forEach(k => { if (ultimo[k] !== undefined) enviar(k, ultimo[k]); });
  enviar('power', true);                            // o holograma se materializa
}
function sair(){
  estado = 'paraOrb';
  trans = { tipo: 'out', t0: performance.now(), orbDone: false };
  orbCv.style.visibility = '';                      // voltando para a bola: o orbe pode reaparecer
  orbCv.style.opacity = '';
  if (musicaAtiva) { musicaAtiva = false; enviar('musica', { ativo: false, nivel: 0, grave: 0 }); }
  enviar('power', false);                           // o holograma se desfaz
}

function sincronizarMusica(orb){
  if (!rostoVisivel || !orb || !orb.musica) return;
  const m = orb.musica();
  if (m && m.ativo) {
    musicaAtiva = true;
    enviar('musica', m);
  } else if (musicaAtiva) {
    musicaAtiva = false;
    enviar('musica', { ativo: false, nivel: 0, grave: 0 });
  }
}

function reconciliar(){
  const orb = window.__orb; if (!orb) return;
  const agora = performance.now();
  sincronizarMusica(orb);
  if (trans){
    const T = trans, dur = T.tipo === 'in' ? DUR_IN : DUR_OUT, u = Math.min(1, (agora - T.t0) / dur);
    if (T.tipo === 'in') {
      const f = Math.max(0, Math.min(1, (u - 0.35) / 0.65));
      orbCv.style.opacity = (1 - f * f * (3 - 2 * f)).toFixed(3);
    }
    if (T.tipo === 'out' && !T.orbDone && u >= 0.45){ T.orbDone = true; orb.reassemble(); }   // a bola se monta enquanto o rosto some
    if (u >= 1){
      if (T.tipo === 'in'){ estado = 'rosto'; orbCv.style.visibility = 'hidden'; orbCv.style.opacity = ''; }
      else { estado = 'orb'; mostrarRosto(false); }
      trans = null;
    }
    return;
  }
  if (estado === 'orb' && modoDesejado === 'normal' && holoPronto && orb.dis() < 0.01){
    estado = 'paraRosto'; aguardaOrb = true;
    orb.disassemble();                              // a bola desmonta (com o som) e o rosto aparece em seguida
  } else if (estado === 'paraRosto' && aguardaOrb){
    if (modoDesejado === 'repouso'){ aguardaOrb = false; estado = 'orb'; orb.reassemble(); }   // desistiu antes do rosto comecar
    else if (orb.dis() >= 0.30){ aguardaOrb = false; entrar(); }
  } else if (estado === 'rosto' && modoDesejado === 'repouso'){
    sair();
  }
}
setInterval(reconciliar, 50);

// duplo clique no rosto = mesmo gesto do duplo clique na bola (liga/desliga a conversa)
function duploClique(){
  const oM = window.__orbModo; if (!oM) return;
  oM.modo(oM.info().modo === 'normal' ? 'repouso' : 'normal');
  try { parent.postMessage({ __jarvis_call: 1 }, '*'); } catch (e) {}
}

addEventListener('message', e => {
  const d = e.data; if (!d) return;
  if (e.source === cena.contentWindow){               // vindo do rosto holografico
    if (d.__jarvis_holo_pronto){
      holoPronto = true; window.__rostoPronto = true;
      Object.keys(ultimo).forEach(k => enviar(k, ultimo[k]));
    } else if (d.__jarvis_holo_dbl) duploClique();
    else if (d.__jarvis_holo_menu) { try { parent.postMessage({ __jarvis_menu: 1 }, '*'); } catch (err) {} }   // botao direito sobre o rosto: abre o menu do Jarvis
    return;
  }
  if (d.__jarvis !== 1 || e.source !== parent) return;   // vindo do Jarvis: repassa ao rosto
  if (d.cmd === 'state' || d.cmd === 'level' || d.cmd === 'coberto'){
    ultimo[d.cmd] = d.v;
    enviar(d.cmd, d.v);
  }
});

// sintetizador de voz: com o rosto na tela, ele se posiciona logo abaixo da cabeca (e nao da bola)
(function(){
  const g0 = window.__orb && window.__orb.geom; if (!g0) return;
  window.__orb.geom = () => {
    const g = g0(), op = +cena.style.opacity || 0;
    if (!rostoVisivel || op <= 0.01) return g;
    const queixo = innerHeight * 0.62;                 // altura do queixo do rosto holografico na tela (medida no enquadramento padrao, ja com o rosto 25% menor)
    return { cx: innerWidth / 2, cy: queixo - g.R * 1.04, R: g.R, k: g.k, vis: Math.max(g.vis, op) };
  };
})();
})();
