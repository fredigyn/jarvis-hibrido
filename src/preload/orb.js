'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const EVENTS = ['status', 'audio', 'interrupted', 'heard', 'turn-complete', 'working', 'mute', 'failure', 'config', 'orb-size', 'painel-fechar', 'painel-abrir', 'task-result', 'resultado-fechar', 'coberto', 'tela-inicio', 'tela-fim', 'cerebro-pedido', 'cerebro-cancelar', 'cerebro', 'cerebro-liberar', 'mic-open'];

contextBridge.exposeInMainWorld('jarvis', {
  config: () => ipcRenderer.invoke('orb:config'),
  setInteractive: (on) => ipcRenderer.send('orb:interactive', !!on),
  toggle: () => ipcRenderer.send('orb:toggle'),
  menu: () => ipcRenderer.send('orb:menu'),
  sendAudio: (base64) => ipcRenderer.send('voice:audio', String(base64)),
  micError: (message) => ipcRenderer.send('voice:mic-error', String(message)),
  navegadorEstado: (aberto) => ipcRenderer.send('navegador:estado', !!aberto),
  escolherCerebro: (id) => ipcRenderer.send('cerebro:escolher', String(id)),
  liberarCerebro: () => ipcRenderer.send('cerebro:liberar'),
  abrirGravacoes: (acao) => ipcRenderer.send('gravador:acao', acao === 'atalho' ? 'atalho' : 'pasta'),
  abrirNanoBanana: () => ipcRenderer.send('nanobanana:abrir'),
  resultadoEstado: (aberto) => ipcRenderer.send('resultado:estado', !!aberto),
  abrirResultado: () => ipcRenderer.invoke('resultado:abrir'),
  abrirLink: (url) => ipcRenderer.send('resultado:link', String(url).slice(0, 2000)),
  copiar: (texto) => ipcRenderer.send('resultado:copiar', String(texto).slice(0, 100000)),
  cerebroResultado: (payload) => ipcRenderer.send('cerebro:resultado', payload),
  cerebroTrecho: (payload) => ipcRenderer.send('cerebro:trecho', payload),
  verTela: () => ipcRenderer.send('tela:ver'),
  alternarMudo: () => ipcRenderer.send('mic:alternar'),
  microfoneSegurar: (ativo) => ipcRenderer.send('mic:segurar', !!ativo),
  alternarMicrofoneAberto: () => ipcRenderer.send('mic:aberto'),
  cancelarTarefa: () => ipcRenderer.send('tarefa:cancelar'),
  interromper: () => ipcRenderer.send('voz:interromper'),
  on: (name, fn) => {
    if (EVENTS.includes(name)) ipcRenderer.on(name, (_event, data) => fn(data));
  }
});
