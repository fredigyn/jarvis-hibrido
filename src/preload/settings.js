'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('settings', {
  get: () => ipcRenderer.invoke('settings:get'),
  save: (patch) => ipcRenderer.invoke('settings:save', patch),
  test: () => ipcRenderer.invoke('settings:test'),
  testVoice: (text) => ipcRenderer.invoke('settings:test-voice', text),
  pickFolder: () => ipcRenderer.invoke('settings:pick-folder')
});
