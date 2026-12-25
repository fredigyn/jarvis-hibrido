'use strict';
// Host do avatar: mantém a interface do Jarvis Híbrido (orb, rosto, painéis, sons)
// e conecta a voz que roda no processo principal: microfone por AudioWorklet,
// áudio PCM 24 kHz por IPC e estados da conversa.
(() => {
  const api = window.jarvis;
  const dom = {
    avatar: document.getElementById('avatar'),
    bubble: document.getElementById('bubble'),
    hint: document.getElementById('hint')
  };

  const AVATAR_STATE = {
    idle: 'idle',
    connecting: 'thinking',
    listening: 'listening',
    speaking: 'speaking',
    thinking: 'thinking',
    working: 'executing',
    error: 'idle'
  };

  function avatarSend(cmd, value) {
    const frame = dom.avatar;
    if (!frame || !frame.contentWindow) return;
    try { frame.contentWindow.postMessage({ __jarvis: 1, cmd, v: value }, '*'); } catch { /* ignore */ }
  }

  let status = 'off';
  let working = false;
  let muted = false;
  let micDeviceId = '';
  let orbSize = 5;
  let awaiting = false;
  let heardAt = 0;
  let errorUntil = 0;
  let micLevel = 0;
  let mic = null;
  let micToken = 0;
  let lastAvatarState = '';
  let coberto = false;   // outra janela por cima do Jarvis (aviso do vigia)
  let lastSpectrumAt = 0;
  let lastSentAgent = -1;
  let lastSentMic = -1;
  let ultimoHit = false; // último "mouse está sobre o orb/rosto" enviado pelo avatar

  // Quando o painel do navegador fecha, devolve o clique-através ao estado que o rosto pedia por último.
  window.addEventListener('painel-fechado', () => api.setInteractive(ultimoHit));

  let bubbleTimer = 0;
  let hintTimer = 0;

  /* ------------------------------------------------------------------ */
  /* Bolha e dica                                                       */
  /* ------------------------------------------------------------------ */
  function showBubble(text, ms = 0, kind = '') {
    clearTimeout(bubbleTimer);
    dom.bubble.textContent = String(text || '');
    dom.bubble.classList.remove('warn', 'error', 'user', 'model');
    if (kind) dom.bubble.classList.add(kind);
    dom.bubble.classList.toggle('show', !!text);
    if (text && ms > 0) bubbleTimer = setTimeout(hideBubble, ms);
  }

  function hideBubble() {
    clearTimeout(bubbleTimer);
    dom.bubble.classList.remove('show');
  }

  function showHint(ms = 0) {
    clearTimeout(hintTimer);
    dom.hint.classList.add('show');
    if (ms > 0) hintTimer = setTimeout(() => dom.hint.classList.remove('show'), ms);
  }

  /* ------------------------------------------------------------------ */
  /* Reprodução (PCM 24 kHz)                                            */
  /* ------------------------------------------------------------------ */
  let player = null;
  let analyser = null;
  let playHead = 0;
  const sources = new Set();
  const agentSamples = new Float32Array(1024);

  function ensurePlayer() {
    if (player) return;
    player = new AudioContext({ sampleRate: 24000 });
    analyser = player.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.28;
    analyser.connect(player.destination);
    playHead = 0;
  }

  function play(base64) {
    if (status === 'off') return;
    ensurePlayer();
    const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
    const pcm = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
    if (!pcm.length) return;
    const buffer = player.createBuffer(1, pcm.length, 24000);
    const out = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768;
    const source = player.createBufferSource();
    source.buffer = buffer;
    source.connect(analyser);
    playHead = Math.max(playHead, player.currentTime + 0.12);
    source.start(playHead);
    playHead += buffer.duration;
    sources.add(source);
    source.onended = () => sources.delete(source);
    awaiting = false;
  }

  function flush() {
    for (const source of sources) { try { source.stop(); } catch { /* ignore */ } }
    sources.clear();
    playHead = 0;
  }

  function agentLevel() {
    if (!analyser || !sources.size) return 0;
    analyser.getFloatTimeDomainData(agentSamples);
    let sum = 0;
    for (const sample of agentSamples) sum += sample * sample;
    return Math.min(1, Math.sqrt(sum / agentSamples.length) * 4.5);
  }

  // 48 bandas em escala logarítmica (80 Hz a 8 kHz), como no avatar antigo.
  function bandsFor(a, rate, count = 48) {
    if (!a) return null;
    const data = new Uint8Array(a.frequencyBinCount);
    a.getByteFrequencyData(data);
    const hz = rate / a.fftSize;
    const out = [];
    for (let i = 0; i < count; i++) {
      const from = Math.floor((80 * Math.pow(100, i / count)) / hz);
      const to = Math.max(from + 1, Math.ceil((80 * Math.pow(100, (i + 1) / count)) / hz));
      let max = 0;
      for (let k = from; k < to && k < data.length; k++) if (data[k] > max) max = data[k];
      out.push(max / 255);
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* Microfone                                                          */
  /* ------------------------------------------------------------------ */
  function toBase64(buffer) {
    let binary = '';
    for (const b of new Uint8Array(buffer)) binary += String.fromCharCode(b);
    return btoa(binary);
  }

  async function startMic() {
    if (mic) return;
    const token = ++micToken;
    mic = { stream: null, context: null, analyser: null };
    try {
      const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: micDeviceId ? { ...audio, deviceId: { exact: micDeviceId } } : audio });
      } catch (err) {
        if (!micDeviceId) throw err;
        stream = await navigator.mediaDevices.getUserMedia({ audio });
      }
      const context = new AudioContext({ sampleRate: 16000 });
      if (token !== micToken) { stream.getTracks().forEach((t) => t.stop()); context.close(); return; }
      const source = context.createMediaStreamSource(stream);
      const micAnalyser = context.createAnalyser();
      micAnalyser.fftSize = 1024;
      micAnalyser.smoothingTimeConstant = 0.5;
      micAnalyser.minDecibels = -85;
      micAnalyser.maxDecibels = -25;
      source.connect(micAnalyser);
      await context.audioWorklet.addModule('pcm-worklet.js');
      if (token !== micToken) { stream.getTracks().forEach((t) => t.stop()); context.close(); return; }
      const node = new AudioWorkletNode(context, 'pcm-worklet');
      node.port.onmessage = ({ data }) => {
        micLevel = muted ? 0 : Math.min(1, Math.max(0, data.rms - 0.006) * 9);
        if (micLevel > 0.12) heardAt = performance.now();
        if (!muted && status === 'on') api.sendAudio(toBase64(data.pcm));
      };
      source.connect(node);
      node.connect(context.destination);
      mic = { stream, context, analyser: micAnalyser };
    } catch (err) {
      if (token !== micToken) return;
      stopMic();
      const message = `Não consegui abrir o microfone (${err.name}). Verifique Configurações do Windows > Privacidade > Microfone.`;
      showBubble(message, 9000, 'error');
      api.micError(message);
    }
  }

  function stopMic() {
    micToken++;
    if (mic) {
      if (mic.stream) mic.stream.getTracks().forEach((track) => track.stop());
      if (mic.context) mic.context.close();
    }
    mic = null;
    micLevel = 0;
  }

  /* ------------------------------------------------------------------ */
  /* Estado visual                                                      */
  /* ------------------------------------------------------------------ */
  function setStatus(next) {
    const previous = status;
    status = next;
    if (status === 'off') {
      stopMic();
      flush();
      awaiting = false;
      avatarSend('level', 0);
      avatarSend('listenLevel', 0);
      avatarSend('listen', false);
    } else {
      ensurePlayer();
      player.resume();
      if (status === 'on') startMic();
    }
    if (previous === 'off' && status !== 'off') avatarSend('rosto', true);
    if (previous !== 'off' && status === 'off') avatarSend('rosto', false);
    if ((previous === 'off') !== (status === 'off')) avatarSend('orbMode', status === 'off' ? 'repouso' : 'normal');   // sessao ligada = orb normal (+20%)
    if (status === 'connecting') showBubble('Conectando…', 0);
    if (previous === 'connecting' && status === 'on') {
      if (muted) showBubble('Segure o bot\u00e3o do microfone para falar.', 4200);
      else showBubble('Pode falar.', 1500);
    }
    if (status === 'off') hideBubble();
    document.body.dataset.state = status === 'off' ? 'sleeping' : status;
    document.body.dataset.connected = status !== 'off' ? 'true' : 'false';
    document.body.dataset.muted = muted ? 'true' : 'false';
  }

  function mode() {
    const now = performance.now();
    if (now < errorUntil) return 'error';
    if (status === 'connecting') return 'connecting';
    if (sources.size) return 'speaking';
    if (status === 'on' && !muted && now - heardAt < 600) return 'listening';
    if (working) return 'working';
    if (status === 'on') return awaiting && now - heardAt < 15000 ? 'thinking' : 'listening';
    return 'idle';
  }

  function tick() {
    const current = mode();
    if (current !== lastAvatarState) {
      lastAvatarState = current;
      avatarSend('state', AVATAR_STATE[current] || 'idle');
    }
    if (status === 'on' && !coberto) {
      const now = performance.now();
      if (now - lastSpectrumAt >= 30) {
        lastSpectrumAt = now;
        const lv = agentLevel();
        const mlv = muted ? 0 : micLevel;
        if (lv !== lastSentAgent) { lastSentAgent = lv; avatarSend('level', lv); }
        if (mlv !== lastSentMic) { lastSentMic = mlv; avatarSend('listenLevel', mlv); }
        const talking = sources.size > 0;
        const bands = talking
          ? bandsFor(analyser, player ? player.sampleRate : 24000)
          : (!muted && mic && mic.analyser ? bandsFor(mic.analyser, mic.context.sampleRate) : null);
        if (bands) avatarSend('spectrum', { who: talking ? 'jarvis' : 'user', b: bands });
      }
    }
    requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------ */
  /* Ponte com o avatar (iframe)                                        */
  /* ------------------------------------------------------------------ */
  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || !dom.avatar || event.source !== dom.avatar.contentWindow) return;
    if (data.__jarvis_ready) {
      avatarSend('size', orbSize);
      avatarSend('coberto', coberto);
      avatarSend('state', AVATAR_STATE[mode()] || 'idle');
      if (status !== 'off') avatarSend('rosto', true);
      avatarSend('orbMode', status === 'off' ? 'repouso' : 'normal');
      return;
    }
    if (data.__jarvis_hit !== undefined) {
      // clique-através: só captura o mouse sobre o orb/rosto; o resto da tela fica livre
      // (com o painel do navegador aberto, quem decide isso é o navegador.js; o último valor fica guardado
      // para ser reaplicado quando o painel fechar e o rosto voltar)
      ultimoHit = !!data.__jarvis_hit;
      if (document.body.dataset.painel !== 'aberto') api.setInteractive(ultimoHit);
      return;
    }
    if (data.__jarvis_abrir_resultado) {
      api.abrirResultado();
      return;
    }
    if (data.__jarvis_gravador) {
      api.abrirGravacoes(data.__jarvis_gravador === 'atalho' ? 'atalho' : 'pasta');
      return;
    }
    if (data.__jarvis_nanobanana) {
      api.abrirNanoBanana();
      return;
    }
    if (data.__jarvis_menu) {
      api.menu();
      return;
    }
    if (data.__jarvis_call) {
      api.toggle();
    }
  });

  document.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    api.menu();
  });

  document.addEventListener('keydown', (event) => {
    // Com o painel do navegador ou o painel de resultado aberto, o Esc só fecha o painel (quem trata é navegador.js/painel.js).
    if (event.key === 'Escape' && status !== 'off' && document.body.dataset.painel !== 'aberto') api.toggle();
  });

  /* ------------------------------------------------------------------ */
  /* Eventos do processo principal                                      */
  /* ------------------------------------------------------------------ */
  api.on('status', (payload) => setStatus(payload && payload.status ? payload.status : 'off'));
  api.on('audio', play);
  api.on('interrupted', flush);
  api.on('heard', () => { awaiting = true; heardAt = performance.now(); });
  api.on('turn-complete', () => { awaiting = false; });
  api.on('working', (value) => {
    working = !!value;
    if (working) showBubble('Trabalhando…', 0);
    else if (status !== 'off') hideBubble();
  });
  api.on('mute', (value) => {
    muted = !!value;
    document.body.dataset.muted = muted ? 'true' : 'false';
    if (status === 'off') return;
    // apertar para falar: so avisa ao abrir o microfone; ao soltar nao mostra nada
    if (!muted) showBubble('Pode falar.', 1500);
  });
  api.on('failure', (message) => {
    errorUntil = performance.now() + 4000;
    if (message) showBubble(String(message), 9000, 'error');
  });
  api.on('config', (config) => {
    if (config) micDeviceId = config.micDeviceId || '';
  });
  api.on('coberto', (value) => {
    coberto = !!value;
    avatarSend('coberto', coberto);
  });
  api.on('orb-size', (value) => {
    orbSize = Number(value) || 5;
    avatarSend('size', orbSize);
  });

  /* ------------------------------------------------------------------ */
  /* Início                                                             */
  /* ------------------------------------------------------------------ */
  (async function init() {
    showHint(6500);
    try {
      const config = await api.config();
      if (config) {
        micDeviceId = config.micDeviceId || '';
        orbSize = Number(config.orbSize) || 5;
        muted = !!config.muted;
        working = !!config.working;
        document.body.dataset.muted = muted ? 'true' : 'false';
        avatarSend('size', orbSize);
        if (config.status && config.status !== 'off') setStatus(config.status);
      }
    } catch { /* ignore */ }
    requestAnimationFrame(tick);
  })();
})();
