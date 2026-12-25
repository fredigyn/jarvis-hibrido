'use strict';
(async function () {
  const form = document.getElementById('form');
  const message = document.getElementById('message');
  const field = (name) => form.elements.namedItem(name);
  let padrao = '';

  function contar() {
    const n = field('personalidade').value.length;
    document.getElementById('count').textContent = `${n} caracteres` + (n > 8000 ? ' — passou do limite (8000), o final será cortado' : '');
  }
  field('personalidade').addEventListener('input', contar);
  // Os botões de características acrescentam uma frase no fim do texto.
  document.getElementById('chips').addEventListener('click', (e) => {
    const frase = e.target.dataset && e.target.dataset.add;
    if (!frase) return;
    const box = field('personalidade');
    if (box.value.includes(frase)) return;
    box.value = (box.value.trim() ? box.value.trim() + ' ' : '') + frase;
    box.scrollTop = box.scrollHeight;
    contar();
  });
  document.getElementById('restore').addEventListener('click', () => {
    field('personalidade').value = padrao;
    contar();
    message.textContent = 'Texto padrão de volta. Clique em Salvar para valer.';
  });

  async function microphones(selected) {
    const select = field('micDeviceId');
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      for (const d of devices.filter((x) => x.kind === 'audioinput' && x.deviceId && x.deviceId !== 'default')) {
        select.add(new Option(d.label || `Microfone ${select.length}`, d.deviceId));
      }
    } catch {}
    if (selected && ![...select.options].some((o) => o.value === selected)) select.add(new Option('Microfone salvo (desconectado)', selected));
    select.value = selected || '';
  }

  async function load() {
    const data = await window.settings.get();
    const voiceList = document.getElementById('voiceList');
    if (!voiceList.options.length) for (const v of data.voices) voiceList.add(new Option(`${v.label} - ${v.tone}`, v.id));
    for (const key of ['voiceMode', 'voiceServer', 'voiceName', 'model', 'serverUrl', 'workdir', 'orbSize', 'fishVoiceId', 'elevenLabsVoiceId']) field(key).value = data[key] || '';
    field('alwaysOnTop').checked = data.alwaysOnTop;
    field('startWithWindows').checked = data.startWithWindows;
    padrao = data.personalidadePadrao || '';
    field('personalidade').value = data.personalidade || padrao;
    contar();
    for (const key of ['googleApiKey', 'serverPassword', 'fishApiKey', 'elevenLabsApiKey']) {
      field(key).value = '';
      field(key).placeholder = data[key + 'Set'] ? 'salva — digite para trocar, um espaço para apagar' : 'não definida';
    }
    document.getElementById('file').textContent = `Salvo em ${data.file}`;
    return data;
  }

  async function save() {
    const patch = {};
    for (const key of ['voiceMode', 'voiceServer', 'voiceName', 'model', 'serverUrl', 'workdir', 'micDeviceId', 'fishVoiceId', 'elevenLabsVoiceId']) patch[key] = field(key).value;
    // Campo de segredo vazio significa "manter como está".
    for (const key of ['googleApiKey', 'serverPassword', 'fishApiKey', 'elevenLabsApiKey']) if (field(key).value) patch[key] = field(key).value;
    if (!patch.model.trim()) patch.model = 'gemini-4-live';
    if (!patch.voiceName.trim()) patch.voiceName = 'Charon';
    patch.orbSize = Number(field('orbSize').value);
    patch.personalidade = field('personalidade').value;
    patch.alwaysOnTop = field('alwaysOnTop').checked;
    patch.startWithWindows = field('startWithWindows').checked;
    await window.settings.save(patch);
    await load();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await save();
    message.textContent = 'Salvo.';
  });
  document.getElementById('testVoice').addEventListener('click', async () => {
    message.textContent = 'Gerando áudio de teste…';
    await save();
    const result = await window.settings.testVoice('Olá! Eu sou o Jarvis. Estou testando a qualidade da minha voz.');
    if (!result || !result.ok) { message.textContent = result?.message || 'Não foi possível testar a voz.'; return; }
    try {
      const bytes = Uint8Array.from(atob(result.audio), (ch) => ch.charCodeAt(0));
      const pcm = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
      const context = new AudioContext({ sampleRate: 24000 });
      const buffer = context.createBuffer(1, pcm.length, 24000);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 32768;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.onended = () => context.close();
      source.start();
      message.textContent = 'Teste concluído. Ouça a voz e compare com a outra API.';
    } catch (err) { message.textContent = 'Áudio recebido, mas não consegui reproduzir: ' + err.message; }
  });
  document.getElementById('test').addEventListener('click', async () => {
    message.textContent = 'Testando…';
    await save();
    const result = await window.settings.test();
    message.textContent = result.message;
  });
  document.getElementById('pick').addEventListener('click', async () => {
    const folder = await window.settings.pickFolder();
    if (folder) field('workdir').value = folder;
  });

  const data = await load();
  await microphones(data.micDeviceId);
})();
