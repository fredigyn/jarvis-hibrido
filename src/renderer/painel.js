'use strict';
// Painel de resultado: quando uma tarefa do cérebro OpenCode local termina, o rosto some e entra um painel digital
// com o texto da resposta e os arquivos alterados, do mesmo tamanho do painel do navegador.
// Na primeira exibição (automática) dura 12 s; reaberto pelo clique no painel do cérebro no HUD, fica fixo até clique ou Esc.
// Leve de propósito: só animação de opacidade/transformação, e o rosto para de ser desenhado enquanto o painel está aberto.
(() => {
  const api = window.jarvis;
  const DURACAO = 12000; // precisa bater com a animação "conta" em painel.css
  const VOLUME = 0.7;    // volume dos sons do painel (0 a 1)

  const $ = (id) => document.getElementById(id);
  const painel = $('painel');
  const avatar = $('avatar');
  if (!api || !painel || !avatar) return;
  const el = { tarefa: $('p-tarefa'), seg: $('p-seg'), corpo: $('p-corpo'), arquivos: $('p-arquivos'), barra: $('p-barra') };

  let aberto = false;
  let interativo = false;
  let fim = 0;
  let timer = 0;
  let relogio = 0;
  let esconder = 0;

  function no(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }

  /* ---------------- texto (markdown simples, sem innerHTML) ---------------- */
  let textoAtual = '';

  function encurtar(url) {
    const s = url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    return s.length > 60 ? s.slice(0, 57) + '…' : s;
  }

  // Link clicável: abre no navegador padrão (o app só aceita http/https) e não fecha o painel.
  function linkEm(pai, texto, url) {
    const a = no('a', 'p-link', texto);
    a.title = url;
    a.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); api.abrirLink(url); });
    pai.appendChild(a);
  }

  function emLinha(pai, texto) {
    const partes = texto.split(/(\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s)<>\]]+|\*\*[^*]+\*\*|`[^`]+`)/);
    for (const parte of partes) {
      if (!parte) continue;
      const md = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(parte);
      if (md) { linkEm(pai, md[1], md[2]); continue; }
      if (/^https?:\/\//.test(parte)) {
        const m = /^(.*?)([.,;:!?]*)$/.exec(parte); // pontuação do fim da frase não faz parte do link
        linkEm(pai, encurtar(m[1]), m[1]);
        if (m[2]) pai.appendChild(document.createTextNode(m[2]));
        continue;
      }
      if (parte.length > 4 && parte.startsWith('**') && parte.endsWith('**')) pai.appendChild(no('strong', '', parte.slice(2, -2)));
      else if (parte.length > 2 && parte.startsWith('`') && parte.endsWith('`')) pai.appendChild(no('code', '', parte.slice(1, -1)));
      else pai.appendChild(document.createTextNode(parte));
    }
  }

  function botaoCopiar(rotulo, pegar, classe) {
    const b = no('button', classe, rotulo);
    b.type = 'button';
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      api.copiar(pegar());
      b.textContent = 'COPIADO';
      clearTimeout(b._t);
      b._t = setTimeout(() => { b.textContent = rotulo; }, 1500);
    });
    return b;
  }

  function blocoCodigo(linhas) {
    const bloco = no('div', 'p-codebloco');
    const topo = no('div', 'p-codetopo');
    topo.appendChild(no('span', '', 'CÓDIGO'));
    const codigo = linhas.join('\n');
    topo.appendChild(botaoCopiar('COPIAR', () => codigo, 'p-copiar'));
    bloco.appendChild(topo);
    bloco.appendChild(no('pre', 'p-code', codigo));
    return bloco;
  }

  function tabela(linhas) {
    const celulas = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    const t = no('div', 'p-tab');
    linhas.forEach((l, i) => {
      const r = no('div', 'p-tr' + (i === 0 ? ' cab' : ''));
      for (const c of celulas(l)) { const d = no('div', 'p-td'); emLinha(d, c); r.appendChild(d); }
      t.appendChild(r);
    });
    return t;
  }

  function desenharTexto(texto) {
    textoAtual = String(texto || '');
    el.corpo.replaceChildren();
    const linhas = textoAtual.replace(/\r/g, '').split('\n');
    let n = 0;
    const add = (bloco) => {
      bloco.style.animationDelay = Math.min(n, 16) * 40 + 'ms';
      el.corpo.appendChild(bloco);
      n++;
    };
    for (let i = 0; i < linhas.length && n < 60; i++) {
      const linha = linhas[i].trimEnd();
      if (/^\s*```/.test(linha)) {            // bloco de código até o próximo ```
        const cod = [];
        for (i++; i < linhas.length && !/^\s*```/.test(linhas[i]); i++) cod.push(linhas[i].trimEnd());
        if (cod.length) add(blocoCodigo(cod));
        continue;
      }
      if (!linha.trim()) continue;
      if (/^\s*\|.*\|\s*$/.test(linha)) {      // tabela: linhas seguidas que começam e terminam com |
        const tab = [];
        for (; i < linhas.length && /^\s*\|.*\|\s*$/.test(linhas[i]); i++) {
          if (!/^\s*\|[\s:|-]+\|\s*$/.test(linhas[i])) tab.push(linhas[i]);   // pula a linha ---|---
        }
        i--;
        if (tab.length) add(tabela(tab.slice(0, 12)));
        continue;
      }
      let bloco;
      if (/^\s*#{1,6}\s+/.test(linha)) {
        bloco = no('div', 'p-h');
        emLinha(bloco, linha.replace(/^\s*#{1,6}\s+/, ''));
      } else if (/^\s*([-*•]|\d+[.)])\s+/.test(linha)) {
        bloco = no('div', 'p-li');
        emLinha(bloco, linha.replace(/^\s*([-*•]|\d+[.)])\s+/, ''));
      } else {
        bloco = no('div', 'p-p');
        emLinha(bloco, linha.trim());
      }
      add(bloco);
    }
    if (!n) add(no('div', 'p-p', 'Tarefa concluída.'));
  }

  function desenharArquivos(files) {
    el.arquivos.replaceChildren();
    const lista = Array.isArray(files) ? files.filter((f) => f && f.file) : [];
    el.arquivos.hidden = !lista.length;
    if (!lista.length) return;
    el.arquivos.appendChild(no('div', 'p-sub', `ARQUIVOS ALTERADOS · ${lista.length}`));
    for (const f of lista.slice(0, 5)) {
      const status = String(f.status || '');
      const tipo = status.startsWith('add') ? 'add' : status.startsWith('del') || status.startsWith('rem') ? 'del' : 'mod';
      const linha = no('div', 'p-arq');
      linha.appendChild(no('span', 'p-marca ' + tipo, tipo === 'add' ? '+' : tipo === 'del' ? '−' : '~'));
      const partes = String(f.file).replace(/\\/g, '/').split('/');
      const nome = partes.pop();
      const pasta = partes.slice(-2).join('/');
      linha.appendChild(no('span', 'p-nome', nome));
      linha.appendChild(no('span', 'p-dir', pasta));
      const cont = no('span', 'p-cont');
      if (f.additions) cont.appendChild(no('span', 'mais', '+' + f.additions));
      if (f.deletions) cont.appendChild(no('span', 'menos', '−' + f.deletions));
      linha.appendChild(cont);
      el.arquivos.appendChild(linha);
    }
    if (lista.length > 5) el.arquivos.appendChild(no('div', 'p-mais', `e mais ${lista.length - 5} arquivo(s)`));
  }

  // Botão COPIAR (resposta inteira) no cabeçalho, ao lado dos segundos.
  el.seg.parentNode.insertBefore(botaoCopiar('COPIAR', () => textoAtual, 'p-copiar tudo'), el.seg);

  /* ---------------- abrir / fechar ---------------- */
  function atualizarSegundos() {
    el.seg.textContent = Math.max(0, Math.ceil((fim - performance.now()) / 1000)) + ' s';
  }

  function setInterativo(on) {
    if (on === interativo) return;
    interativo = on;
    painel.style.cursor = on ? 'pointer' : '';
    api.setInteractive(on);
  }

  function abrir(dados) {
    if (!dados || typeof dados !== 'object') return;
    el.tarefa.textContent = String(dados.task || '').replace(/\s+/g, ' ').slice(0, 90);
    desenharTexto(dados.text);
    desenharArquivos(dados.files);

    const primeira = !aberto;
    aberto = true;
    const semTimer = !!dados.semTimer; // reaberto pelo painel do cérebro: sem contagem, fecha só com clique/Esc
    painel.classList.toggle('sem-tempo', semTimer);
    document.body.dataset.painel = 'aberto';
    api.resultadoEstado(true);
    clearTimeout(esconder);

    if (primeira) {
      painel.hidden = false;
      painel.classList.remove('saindo');
      void painel.offsetWidth;
      painel.classList.add('on');
      avatar.classList.add('recolhe');
      // depois da animação o rosto sai de cena (display:none) e para de gastar placa de vídeo
      esconder = setTimeout(() => { if (aberto) avatar.style.display = 'none'; }, 480);
      somAbrir();
    }

    clearTimeout(timer); timer = 0;
    clearInterval(relogio); relogio = 0;
    if (semTimer) { el.seg.textContent = ''; return; }

    // reinicia a barra de contagem
    el.barra.style.animation = 'none';
    void el.barra.offsetWidth;
    el.barra.style.animation = '';

    fim = performance.now() + DURACAO;
    timer = setTimeout(fechar, DURACAO);
    atualizarSegundos();
    relogio = setInterval(atualizarSegundos, 250);
  }

  function fechar() {
    if (!aberto) return;
    aberto = false;
    clearTimeout(timer);
    clearTimeout(esconder);
    clearInterval(relogio);
    document.body.dataset.painel = '';
    api.resultadoEstado(false);
    setInterativo(false);
    window.dispatchEvent(new Event('painel-fechado')); // orb.js devolve o clique ao estado do rosto

    painel.classList.remove('on');
    painel.classList.add('saindo');
    avatar.style.display = '';
    void avatar.offsetWidth;
    avatar.classList.remove('recolhe');
    somFechar();
    setTimeout(() => {
      if (aberto) return;
      painel.hidden = true;
      painel.classList.remove('saindo');
    }, 420);
  }

  // clique atravessa a janela inteira, menos em cima do painel
  window.addEventListener('mousemove', (e) => {
    if (!aberto) return;
    const r = painel.getBoundingClientRect();
    setInterativo(e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
  });
  painel.addEventListener('click', fechar);
  document.addEventListener('keydown', (e) => { if (aberto && e.key === 'Escape') { e.preventDefault(); fechar(); } });

  api.on('task-result', abrir);
  api.on('resultado-fechar', fechar);

  /* ---------------- sons (sintetizados, sem arquivo) ---------------- */
  let ctx = null;
  let ruido = null;
  let dormir = 0;

  function contexto() {
    if (ctx) return ctx;
    ctx = new AudioContext();
    const n = Math.floor(ctx.sampleRate * 0.8);
    ruido = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = ruido.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  // Uma nota de "vidro": dois seios levemente desafinados, ataque curto e decaimento longo.
  function nota(c, dest, freq, t, dur, pico) {
    for (const cents of [-4, 4]) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq;
      o.detune.value = cents;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(pico / 2, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(dest);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  // Sopro de ar que varre de uma frequência a outra.
  function varredura(c, dest, t, dur, de, ate, pico) {
    const s = c.createBufferSource();
    s.buffer = ruido;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 5;
    f.frequency.setValueAtTime(de, t);
    f.frequency.exponentialRampToValueAtTime(ate, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(pico, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(dest);
    s.start(t);
    s.stop(t + Math.min(dur, 0.75) + 0.05);
  }

  // Batida grave e curta, só para dar corpo.
  function grave(c, dest, t, de, ate, dur, pico) {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(de, t);
    o.frequency.exponentialRampToValueAtTime(ate, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(pico, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function tocar(montar) {
    try {
      const c = contexto();
      clearTimeout(dormir);
      const iniciar = () => {
        const t = c.currentTime + 0.02;
        const mestre = c.createGain();
        mestre.gain.value = VOLUME;
        const filtro = c.createBiquadFilter();
        filtro.type = 'lowpass';
        filtro.frequency.value = 7000;
        const eco = c.createDelay(0.5);
        eco.delayTime.value = 0.19;
        const volta = c.createGain();
        volta.gain.value = 0.28;
        const molhado = c.createGain();
        molhado.gain.value = 0.3;
        mestre.connect(filtro);
        mestre.connect(eco);
        eco.connect(volta);
        volta.connect(eco);
        eco.connect(molhado);
        molhado.connect(filtro);
        filtro.connect(c.destination);
        montar(c, mestre, t);
        setTimeout(() => { try { [mestre, filtro, eco, volta, molhado].forEach((n) => n.disconnect()); } catch { /* ignore */ } }, 3500);
      };
      c.resume().then(iniciar, iniciar);
      // contexto parado quando não há som: não gasta processador à toa
      dormir = setTimeout(() => { c.suspend().catch(() => {}); }, 4500);
    } catch { /* sem áudio: o painel funciona igual */ }
  }

  function somAbrir() {
    tocar((c, m, t) => {
      varredura(c, m, t, 0.6, 400, 4200, 0.07);
      grave(c, m, t, 95, 48, 0.5, 0.22);
      [659.25, 987.77, 1318.51, 1661.2].forEach((f, i) => nota(c, m, f, t + 0.08 + i * 0.075, 1.1 - i * 0.1, 0.09));
    });
  }

  function somFechar() {
    tocar((c, m, t) => {
      varredura(c, m, t, 0.4, 3200, 380, 0.05);
      nota(c, m, 1318.51, t, 0.45, 0.08);
      nota(c, m, 987.77, t + 0.09, 0.55, 0.08);
      nota(c, m, 659.25, t + 0.18, 0.7, 0.07);
      grave(c, m, t + 0.05, 70, 40, 0.35, 0.14);
    });
  }
})();
