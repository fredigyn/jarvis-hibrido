'use strict';
// Barra de botões no fim da tela: mutar microfone, Ver tela (clique ou Tab) e cancelar tarefa. Aqui ficam só a interface:
// som sintetizado, animação de scanner no botão Ver tela e os cliques (a captura e o resto rodam no processo principal).
(() => {
  const api = window.jarvis;
  const caixa = document.getElementById('vertela');
  const botao = document.getElementById('vt-botao');
  const nota = document.getElementById('vt-nota');
  const mudo = document.getElementById('vt-mudo');
  const micAberto = document.getElementById('vt-mic-aberto');
  const cancelar = document.getElementById('vt-cancelar');
  const configuracoes = document.getElementById('vt-configuracoes');
  if (!api || !caixa || !botao || !mudo || !micAberto || !cancelar || !configuracoes) return;
  const anelCaixa = botao.parentElement;

  let ocupado = false;
  let travaTimer = 0;
  let notaTimer = 0;
  let animTimer = 0;

  /* ---------------------------- legenda ---------------------------- */
  function dizer(texto, ms = 2000, erro = false) {
    clearTimeout(notaTimer);
    nota.textContent = texto;
    nota.classList.toggle('erro', !!erro);
    nota.classList.toggle('show', !!texto);
    if (texto && ms > 0) notaTimer = setTimeout(() => nota.classList.remove('show'), ms);
  }

  /* ----------------------------- som ------------------------------- */
  // Sintetizado (sem arquivo): varredura que sobe enquanto a linha desce, "clique" de obturador e dois bips curtos.
  let audio = null;
  function som() {
    try {
      audio = audio || new AudioContext();
      if (audio.state === 'suspended') audio.resume();
      const t = audio.currentTime + 0.02;
      const mestre = audio.createGain();
      mestre.gain.value = 0.5;
      mestre.connect(audio.destination);

      // 1) varredura do scanner (0 a 0,75 s)
      const osc = audio.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, t);
      osc.frequency.exponentialRampToValueAtTime(2000, t + 0.75);
      const filtro = audio.createBiquadFilter();
      filtro.type = 'bandpass';
      filtro.Q.value = 7;
      filtro.frequency.setValueAtTime(500, t);
      filtro.frequency.exponentialRampToValueAtTime(3400, t + 0.75);
      const g1 = audio.createGain();
      g1.gain.setValueAtTime(0.0001, t);
      g1.gain.exponentialRampToValueAtTime(0.16, t + 0.1);
      g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
      osc.connect(filtro); filtro.connect(g1); g1.connect(mestre);
      osc.start(t); osc.stop(t + 0.85);

      // 2) obturador: estalo curto de ruído filtrado
      const n = Math.floor(audio.sampleRate * 0.06);
      const buf = audio.createBuffer(1, n, audio.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const ruido = audio.createBufferSource();
      ruido.buffer = buf;
      const alto = audio.createBiquadFilter();
      alto.type = 'highpass';
      alto.frequency.value = 1800;
      const g2 = audio.createGain();
      g2.gain.setValueAtTime(0.22, t + 0.74);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.82);
      ruido.connect(alto); alto.connect(g2); g2.connect(mestre);
      ruido.start(t + 0.74);

      // 3) dois bips de confirmação
      [[1320, 0.84], [1760, 0.94]].forEach(([freq, quando]) => {
        const o = audio.createOscillator();
        o.type = 'sine';
        o.frequency.value = freq;
        const g = audio.createGain();
        g.gain.setValueAtTime(0.0001, t + quando);
        g.gain.exponentialRampToValueAtTime(0.1, t + quando + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + quando + 0.1);
        o.connect(g); g.connect(mestre);
        o.start(t + quando); o.stop(t + quando + 0.12);
      });
    } catch { /* sem áudio: segue só com a animação */ }
  }

  /* ---------------------------- animação --------------------------- */
  function animar() {
    clearTimeout(animTimer);
    botao.classList.remove('scan');
    anelCaixa.classList.remove('scan');
    void botao.offsetWidth; // reinicia a animação
    botao.classList.add('scan');
    anelCaixa.classList.add('scan');
    animTimer = setTimeout(() => { botao.classList.remove('scan'); anelCaixa.classList.remove('scan'); }, 1700);
  }

  /* ------------------------------ ação ----------------------------- */
  const conectado = () => document.body.dataset.connected === 'true';

  function pedir() {
    if (ocupado || !conectado()) return;
    ocupado = true;
    clearTimeout(travaTimer);
    travaTimer = setTimeout(() => { ocupado = false; }, 6000); // segurança: nunca trava o botão
    api.verTela();
  }

  botao.addEventListener('click', pedir);

  // Tab: só vale com a janela do Jarvis em foco (um Tab global quebraria a tecla em todos os outros programas).
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return;
    if (!conectado() || document.body.dataset.painel === 'aberto') return;
    e.preventDefault();
    pedir();
  });

  // O orbe é "clique-através"; sobre a barra de botões ele precisa receber o mouse.
  caixa.addEventListener('mouseenter', () => api.setInteractive(true));
  caixa.addEventListener('mouseleave', () => {
    api.setInteractive(conectado());
    if (nota.dataset.hover === '1') { nota.dataset.hover = ''; nota.classList.remove('show'); }
  });
  // Legenda com o nome do botão sob o mouse.
  [botao, mudo, micAberto, cancelar, configuracoes].forEach((b) => {
    b.addEventListener('mouseenter', () => { if (!ocupado) { dizer(b.dataset.nome, 0); nota.dataset.hover = '1'; } });
    b.addEventListener('mouseleave', () => { if (nota.dataset.hover === '1') { nota.dataset.hover = ''; nota.classList.remove('show'); } });
  });

  // Apertar para falar: o microfone so fica aberto enquanto o botao esta pressionado.
  let falando = false;
  const falar = (ativo) => {
    if (ativo === falando) return;
    if (ativo && !conectado()) return;
    falando = ativo;
    mudo.classList.toggle('falando', ativo);
    api.microfoneSegurar(ativo);
  };
  mudo.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    try { mudo.setPointerCapture(e.pointerId); } catch (_) {}
    falar(true);
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((nome) => mudo.addEventListener(nome, () => falar(false)));
  mudo.addEventListener('contextmenu', (e) => e.preventDefault());
  mudo.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); falar(true); } });
  mudo.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') falar(false); });
  mudo.addEventListener('blur', () => falar(false));
  window.addEventListener('blur', () => falar(false));
  // Se a conversa acabar com o botao pressionado, solta o estado visual.
  api.on('status', (v) => { if (!v || v.status === 'off') { falando = false; mudo.classList.remove('falando'); } });
  micAberto.addEventListener('click', () => {
    if (!conectado()) return;
    api.alternarMicrofoneAberto();
  });
  api.on('mic-open', (ativo) => {
    const aberto = !!ativo;
    micAberto.classList.toggle('aberto', aberto);
    mudo.classList.toggle('modo-aberto', aberto);
    micAberto.setAttribute('aria-pressed', aberto ? 'true' : 'false');
    micAberto.dataset.nome = aberto ? 'Desativar microfone aberto' : 'Ativar microfone aberto';
    micAberto.title = micAberto.dataset.nome;
    micAberto.setAttribute('aria-label', micAberto.dataset.nome);
  });
  cancelar.addEventListener('click', () => { if (conectado()) api.interromper(); });
  // O botão dedicado de configurações abre o mesmo menu do clique direito no orbe.
  configuracoes.addEventListener('click', () => api.menu());

  // Cancelar só fica ativo enquanto o Jarvis está executando uma tarefa no cérebro web.
  api.on('status', (v) => { cancelar.disabled = !v || v.status === 'off'; });
  api.on('working', (v) => {
    const trabalhando = !!v;
    caixa.dataset.trabalhando = trabalhando ? 'true' : 'false';
    cancelar.disabled = !conectado();
  });
  api.config().then((c) => {
    if (c) cancelar.disabled = c.status === 'off';
    if (c && c.working) caixa.dataset.trabalhando = 'true';
  }).catch(() => {});

  api.on('tela-inicio', () => { animar(); som(); nota.dataset.hover = ''; dizer('Escaneando…', 0); });
  api.on('tela-fim', (r) => {
    ocupado = false;
    clearTimeout(travaTimer);
    nota.dataset.hover = '';
    if (r && r.ok) dizer('Tela enviada', 1800);
    else dizer((r && r.error) || 'Não consegui ver a tela', 3500, true);
  });
})();
