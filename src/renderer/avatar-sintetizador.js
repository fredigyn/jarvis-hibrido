(() => {
'use strict';
let trabalhando = false, extLvl = 0, extT = -1e9, janelaCoberta = false;
// ---------- MODO TRABALHANDO: olhos vermelhos que se intensificam + partÃ­culas 20% mais rÃ¡pidas + som ----------
const VEL_PADRAO = 0.80;   // velocidade das partÃ­culas no modo padrÃ£o (1 = antes; 0.80 = 20% mais lenta)
const TRAB_ACEL = 0.20, TRAB_SUBIDA = 4.0, TRAB_PULSO = 2.4, SOM_TRAB_VOL = 0.23375;
let trabT0 = 0, trabAnt = false, olhoK = 0, tAnim = performance.now()/1000;
let actxT = null, somTrab = null, somTrabBuf = null, somTrabCarregando = false;
// espectro (48 faixas) do som do modo trabalhando, para o sintetizador de voz danÃ§ar junto com ele
let bandasTF = null; const bandasTO = new Array(48).fill(0);
const SINT_TRABALHO_ESC = 1.0;   // forÃ§a do sintetizador no modo trabalhando
// nÃ­vel Ãºnico do sintetizador em todos os modos (duplo clique iniciar, duplo clique voltar ao orb, trabalhando):
// o sinal de cada som Ã© nivelado para ter sempre a mesma mÃ©dia, entÃ£o a animaÃ§Ã£o fica igual nÃ£o importa o volume do Ã¡udio.
const SINT_NIVEL = 0.40;   // mÃ©dia alvo das 48 faixas (0 a 1): menor = mais discreto, maior = mais intenso
const sintAuto = {};
function sintNivelar(b, chave){
  let m = 0; for(let i=0;i<b.length;i++) m += b[i]; m /= b.length;
  const st = sintAuto[chave] || (sintAuto[chave] = { m:0, g:1 });
  st.m += (m - st.m)*0.15;
  const gAlvo = st.m > 0.01 ? Math.min(2.5, Math.max(0.1, SINT_NIVEL/st.m)) : st.g;
  st.g += (gAlvo - st.g)*(gAlvo < st.g ? 0.35 : 0.04);   // desce rÃ¡pido (evita estourar), sobe devagar
  return b.map(x=>Math.min(1, x*st.g));
}
function bandasTrabalho(){
  if(!somTrab || !somTrab.an) return null;
  const an = somTrab.an, n = an.frequencyBinCount;
  if(!bandasTF || bandasTF.length !== n) bandasTF = new Uint8Array(n);
  an.getByteFrequencyData(bandasTF);
  const ate = Math.min(n-1, 150);
  for(let i=0;i<48;i++){
    const a = Math.max(1, Math.floor(Math.pow(ate, i/48))), b = Math.max(a+1, Math.floor(Math.pow(ate, (i+1)/48)));
    let s = 0; for(let k=a;k<b && k<n;k++) s += bandasTF[k];
    bandasTO[i] = Math.min(1, (s/(b-a))/255*1.7*SINT_TRABALHO_ESC);
  }
  return bandasTO;
}
// decodifica o mp3 do modo trabalhando (sons.js) uma unica vez
function somTrabalhoCarregar(){
  if(somTrabBuf || somTrabCarregando || !actxT) return;
  const uri = window.SONS_JARVIS && window.SONS_JARVIS.trabalhando; if(!uri) return;
  somTrabCarregando = true;
  try{
    const bin = atob(uri.slice(uri.indexOf(',')+1)), dados = new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) dados[i] = bin.charCodeAt(i);
    actxT.decodeAudioData(dados.buffer).then(b=>{ somTrabBuf = b; somTrabCarregando = false; }).catch(()=>{ somTrabCarregando = false; });
  }catch(e){ somTrabCarregando = false; }
}
// som do modo trabalhando: o mp3 do usuario em loop, entrando e saindo suave
function somTrabalhoIniciar(){
  if(somTrab) return;
  try{
    if(!actxT) actxT = new (window.AudioContext || window.webkitAudioContext)();
    if(actxT.state === 'suspended') actxT.resume();
    if(!somTrabBuf){ somTrabalhoCarregar(); return; }   // 1a vez: carrega e comeca assim que ficar pronto (o laco chama de novo)
    const c = actxT, t = c.currentTime;
    const master = c.createGain(); master.gain.value = 0; master.connect(c.destination);
    master.gain.setTargetAtTime(SOM_TRAB_VOL, t, 0.15);
    const src = c.createBufferSource(); src.buffer = somTrabBuf; src.loop = true; src.connect(master); src.start(t);
    const an = c.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = 0.6;   // sÃ³ "escuta" o som (antes do volume), para o sintetizador
    const mudo = c.createGain(); mudo.gain.value = 0; src.connect(an); an.connect(mudo); mudo.connect(c.destination);
    somTrab = { master, fontes:[src], an, mudo };
  }catch(e){ somTrab = null; }
}function somTrabalhoParar(){
  if(!somTrab) return;
  const s = somTrab; somTrab = null;
  try{ s.master.gain.setTargetAtTime(0, actxT.currentTime, 0.15); }catch(e){}
  setTimeout(()=>{ try{ s.fontes.forEach(o=>o.stop()); s.master.disconnect(); if(s.an) s.an.disconnect(); if(s.mudo) s.mudo.disconnect(); }catch(e){} }, 1000);
}
// ---------- SINTETIZADOR DE VOZ HOLOGRÃFICO (abaixo da cabeÃ§a) ----------
const SN = 48;
const sintCv = document.createElement('canvas');
sintCv.id = 'sint'; sintCv.style.cssText = 'position:fixed;pointer-events:none;z-index:4;display:none;';
document.body.appendChild(sintCv);
const sintX = sintCv.getContext('2d');
const sintAlvo = new Float32Array(SN), sintVal = new Float32Array(SN), sintPico = new Float32Array(SN);
let sintQuem = 'user', sintT = -1e9, sintNivel = 0, sintFase = 0;
const sintCor = [90,200,255];
function sintReceber(v){
  if(!v || !Array.isArray(v.b)) return;
  for(let i=0;i<SN;i++) sintAlvo[i] = Math.max(0, Math.min(1, +v.b[i] || 0));
  sintQuem = v.who === 'jarvis' ? 'jarvis' : 'user';
  sintT = performance.now()/1000;
}
function desenharSintetizador(agora, dt){
  // posiÃ§Ã£o: logo abaixo do orb (acompanha tamanho e posiÃ§Ã£o do orb); sÃ³ aparece no modo normal
  const gm = (window.__orb && window.__orb.geom) ? window.__orb.geom() : null;
  const reatorAtivo = !!document.getElementById('reator-palco')?.classList.contains('visivel');
  if(!gm || gm.k < 0.02 || (!reatorAtivo && gm.vis < 0.02)){ if(sintCv.style.display !== 'none') sintCv.style.display = 'none'; return; }
  sintCv.style.display = 'block';
  const SINT_ESC = 0.541875*1.3*1.2*1.25*1.2, SINT_DESCE = 16, SINT_MENOS_LARGURA = 0, SINT_TAMANHO_EXTRA = 1.2;   // tamanho do sintetizador (+30%, +20% e +25%) e quanto desce abaixo do orb (76 px = 2 cm)
  const topoBase = gm.cy + gm.R*1.04 + SINT_DESCE, livre = innerHeight - 100 - topoBase, topoY = topoBase;   /* EXTRA = desce mais 2 cm (113 px nesta tela de 34x19 cm), sem mudar o tamanho */   // 100 px: faixa dos botÃµes no fim da tela
  const alt = Math.max(50, Math.min(gm.R*0.95, livre/(0.62*SINT_ESC*SINT_TAMANHO_EXTRA)));
  const W = Math.round(alt*1.8*SINT_ESC*SINT_TAMANHO_EXTRA) + 38 - SINT_MENOS_LARGURA, H = Math.round(alt*0.62*SINT_ESC*SINT_TAMANHO_EXTRA);   // +38 px de largura (1 cm)
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  if(sintCv.width !== Math.round(W*dpr) || sintCv.height !== Math.round(H*dpr)){
    sintCv.width = Math.round(W*dpr); sintCv.height = Math.round(H*dpr);
    sintCv.style.width = W+'px'; sintCv.style.height = H+'px';
  }
  sintCv.style.left = Math.round(gm.cx - W/2)+'px';
  sintCv.style.top = Math.round(Math.min(innerHeight - H - 4, topoY))+'px';
  sintCv.style.opacity = (gm.k*(reatorAtivo ? 1 : gm.vis)).toFixed(3);

  const vivo = agora - sintT < 0.3;
  let soma = 0;
  for(let i=0;i<SN;i++){
    const alvo = vivo ? Math.pow(sintAlvo[i], 1.6) : 0;
    sintVal[i] += (alvo - sintVal[i])*(1-Math.exp(-dt*(alvo>sintVal[i] ? 28 : 9)));
    sintPico[i] = Math.max(sintVal[i], sintPico[i] - dt*0.45);
    soma += sintVal[i];
  }
  sintNivel += (Math.min(1, soma/SN*2.2) - sintNivel)*(1-Math.exp(-dt*10));
  sintFase += dt*(0.8 + 3.2*sintNivel);
  // cor: vocÃª = turquesa Â· Jarvis = azul gelo Â· trabalhando = vermelho dos olhos
  const meta = trabalhando ? [255,60,45] : (sintQuem === 'jarvis' && vivo ? [105,170,255] : [60,240,215]);
  for(let k=0;k<3;k++) sintCor[k] += (meta[k]-sintCor[k])*(1-Math.exp(-dt*5));
  const cor = a => 'rgba('+(sintCor[0]|0)+','+(sintCor[1]|0)+','+(sintCor[2]|0)+','+Math.max(0,Math.min(1,a))+')';

  const g = sintX;
  g.setTransform(dpr,0,0,dpr,0,0); g.clearRect(0,0,W,H);
  g.globalCompositeOperation = 'lighter';
  const cx = W/2, cy = H*0.40, by = H*0.82, n = sintNivel;
  const elipse = (rx, ry, y, a0, a1, esp, alfa) => { g.beginPath(); g.ellipse(cx,y,rx,ry,0,a0,a1); g.lineWidth = esp; g.strokeStyle = cor(alfa); g.stroke(); };

  // cone de projeÃ§Ã£o
  const cone = g.createLinearGradient(0,by,0,cy);
  cone.addColorStop(0, cor(0.16+0.18*n)); cone.addColorStop(1, cor(0));
  g.fillStyle = cone;
  g.beginPath(); g.moveTo(cx-W*0.10,by); g.lineTo(cx-W*0.44,cy); g.lineTo(cx+W*0.44,cy); g.lineTo(cx+W*0.10,by); g.fill();

  // base do projetor: anÃ©is em perspectiva com arcos girando
  elipse(W*0.30, H*0.10, by, 0, 6.2832, 1, 0.22);
  elipse(W*0.20*(1+0.08*n), H*0.066*(1+0.08*n), by, 0, 6.2832, 1.5, 0.45+0.4*n);
  for(let i=0;i<3;i++){
    const a = sintFase*0.55 + i*2.094;
    elipse(W*0.255, H*0.084, by, a, a+0.9, 2.5, 0.75);
    elipse(W*0.34, H*0.115, by, -a*0.7, -a*0.7+0.45, 1, 0.5);
  }
  for(let i=0;i<48;i++){
    const a = i/48*6.2832 - sintFase*0.2, v = sintVal[i], r = 1 + v*0.22;
    g.fillStyle = cor(0.25+0.7*v);
    g.fillRect(cx+Math.cos(a)*W*0.30*r-1, by+Math.sin(a)*H*0.10*r-1, 2, 2);
  }

  // barras espelhadas: graves no centro, agudos nas pontas, com marcador de pico
  const passo = W*0.46/SN, larg = Math.max(1.2, passo*0.55);
  for(let i=0;i<SN;i++){
    const queda = 1 - Math.pow(i/SN, 3)*0.75;
    const h = Math.max(1, sintVal[i]*H*0.34*queda), p = sintPico[i]*H*0.34*queda;
    for(const lado of [-1,1]){
      const x = cx + lado*(i+0.5)*passo - larg/2;
      g.fillStyle = cor((0.10+0.25*sintVal[i])*queda); g.fillRect(x-larg*0.6, cy-h*1.08, larg*2.2, h*2.16);
      g.fillStyle = cor((0.45+0.55*sintVal[i])*queda); g.fillRect(x, cy-h, larg, h*2);
      if(p > 3){ g.fillStyle = 'rgba(230,250,255,'+(0.55*queda)+')'; g.fillRect(x, cy-p-2.5, larg, 1.2); g.fillRect(x, cy+p+1.3, larg, 1.2); }
    }
  }

  // fitas de onda que seguem o som
  for(let f=0;f<3;f++){
    g.beginPath();
    for(let x=0;x<=120;x++){
      const u = x/120, d = Math.abs(u-0.5)*2, v = sintVal[Math.min(SN-1, (d*(SN-1))|0)];
      const env = Math.pow(1-d*d, 1.5);
      const y = cy + Math.sin(u*(11+f*5) + sintFase*(2.2+f*0.7)*(f%2?-1:1)) * env * (H*0.012 + H*0.20*(0.55*v+0.45*n)*(1-f*0.22));
      const px = cx + (u-0.5)*W*0.96;
      if(x) g.lineTo(px,y); else g.moveTo(px,y);
    }
    g.strokeStyle = cor(0.10); g.lineWidth = 5; g.stroke();
    g.strokeStyle = f===0 ? 'rgba(225,250,255,'+(0.35+0.5*n)+')' : cor(0.55-f*0.15); g.lineWidth = f===0 ? 1.3 : 1; g.stroke();
  }

  // linhas de varredura do holograma
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = 'rgba(0,0,0,0.28)';
  for(let y=(sintFase*5)%4; y<H; y+=4) g.fillRect(0,y,W,1.2);
  g.globalCompositeOperation = 'source-over';
}


// ---------- estados e mensagens do Jarvis ----------
const orbNormal = () => !!(window.__orb && window.__orb.geom && window.__orb.geom().k > 0.5);
addEventListener('message', e => {
  const d = e.data;
  if(!d || d.__jarvis !== 1 || e.source !== parent) return;
  const agora = performance.now()/1000;
  switch(d.cmd){
    case 'coberto': janelaCoberta = !!d.v; window.__janelaCoberta = janelaCoberta; break;
    case 'state': trabalhando = (d.v === 'executing'); break;
    case 'spectrum': sintReceber(d.v); break;
    case 'size': if(window.__setOrbSize){ const nv = +d.v || 5; window.__setOrbSize(({ 1: .2, 2: .35, 3: .55, 3.5: .65, 4: .75, 4.5: .875, 5: 1, 5.5: 1.125 })[nv] || 1); } break;
    case 'level': extLvl = Math.max(0,Math.min(1,+d.v||0)); extT = agora; break;
  }
});
let ultimo = performance.now()/1000, ultimoQuadro = 0;
(function loop(){
  requestAnimationFrame(loop);
  const ms = performance.now();
  if(ms - ultimoQuadro < 1000/60 - 1) return;
  ultimoQuadro = ms;
  const agora = ms/1000, dt = Math.min(0.1, agora-ultimo); ultimo = agora;
  const speakExt = (agora-extT) < 0.45 && extLvl > 0.03;
  const normal = orbNormal();
  if(trabalhando && !speakExt && normal) somTrabalhoIniciar(); else if(somTrab) somTrabalhoParar();   // som do modo trabalhando
  if(window.__orb && window.__orb.bandas){ const bd = window.__orb.bandas(); if(bd) sintReceber({ b: sintNivelar(bd, 'transicao'), who: 'jarvis' }); }
  { const bt = bandasTrabalho(); if(bt) sintReceber({ b: sintNivelar(bt, 'trabalhando'), who: 'jarvis' }); }
  desenharSintetizador(agora, dt);
})();
try{ parent.postMessage({__jarvis_ready:1},'*'); }catch(e){}
})();


