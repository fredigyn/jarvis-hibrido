'use strict';
const fs = require('fs');
const path = require('path');
const { PERSONALIDADE_PADRAO } = require('./personalidade');

const DEFAULTS = {
  orbSize: 5,
  alwaysOnTop: false, // desligado = Jarvis no fundo, atrás das outras janelas
  startWithWindows: false,
  voiceServer: 'auto', // auto | opencode | google
  voiceName: 'Charon',
  voiceMode: 'gemini', // gemini | clonada | fish | elevenlabs
  fishApiKey: '',
  fishVoiceId: '',
  elevenLabsApiKey: '',
  elevenLabsVoiceId: '',
  personalidade: '', // vazio = usa a personalidade padrão (personalidade.js)
  model: 'gemini-4-live',
  serverUrl: '',
  serverPassword: '',
  googleApiKey: '',
  micDeviceId: '',
  workdir: '', // pasta de trabalho das tarefas do cérebro OpenCode (vazio = pasta do usuário)
  sessionId: '', // sessão "Jarvis" reaproveitada no OpenCode
  cerebroAnterior: '', // cérebro a devolver quando o modo imagem (Gemini) fechar
  cerebro: 'claude' // id de um cérebro de cerebros.js — página web ou 'opencode' local
};
const SECRETS = ['serverPassword', 'googleApiKey', 'fishApiKey', 'elevenLabsApiKey'];

// crypto é o safeStorage do Electron (DPAPI no Windows).
function createStore(file, crypto) {
  const canEncrypt = () => !!crypto && crypto.isEncryptionAvailable();
  const seal = (v) => (v && canEncrypt() ? 'enc:' + crypto.encryptString(v).toString('base64') : v);
  const open = (v) => {
    if (!v || !v.startsWith('enc:')) return v || '';
    try { return crypto.decryptString(Buffer.from(v.slice(4), 'base64')); } catch { return ''; }
  };

  let data = { ...DEFAULTS };
  try {
    data = { ...data, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch (err) {
    // Arquivo corrompido é preservado antes de voltar ao padrão.
    if (err.code !== 'ENOENT') try { fs.copyFileSync(file, file + '.bak'); } catch {}
  }

  // O Gemini 4 Live substitui o 3.8 Live: mesmo endpoint, só muda o nome do modelo.
  const migrated = data.model === 'gemini-3.8-live';
  if (migrated) data.model = 'gemini-4-live';

  const save = () => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2));
    fs.renameSync(file + '.tmp', file);
  };
  if (migrated) save();

  return {
    file,
    get(key) { return SECRETS.includes(key) ? open(data[key]) : data[key]; },
    set(patch) {
      for (const [k, v] of Object.entries(patch)) {
        if (!(k in DEFAULTS)) continue;
        data[k] = SECRETS.includes(k) ? seal(v) : v;
      }
      save();
    },
    // Visão segura para a janela de configurações: segredos nunca saem do processo principal.
    publicView() {
      const view = { ...data };
      for (const k of SECRETS) { view[k + 'Set'] = !!data[k]; delete view[k]; }
      return view;
    }
  };
}

module.exports = { createStore, DEFAULTS, SECRETS };
