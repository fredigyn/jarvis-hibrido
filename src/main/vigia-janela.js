'use strict';

// Vigia de janela: quando outra janela cobre a maior parte da tela, o Jarvis quase para de desenhar (poupa CPU e GPU).
// Só precisa rodar quando "Sempre no topo" está desligado e o orbe está visível.

const path = require('path');
const { spawn } = require('child_process');

function criarVigia({ getOrb, getStore, toOrb }) {
  let processo = null;

  function parar() {
    const p = processo;
    processo = null;
    if (p) { try { p.kill(); } catch {} }
    toOrb('coberto', false);
  }

  // Só mata o processo, sem avisar a interface (usado ao sair do aplicativo).
  function encerrar() {
    const p = processo;
    processo = null;
    if (p) { try { p.kill(); } catch {} }
  }

  function vigiar() {
    const orb = getOrb();
    const store = getStore();
    if (process.platform !== 'win32' || processo || !orb || !orb.isVisible() || store.get('alwaysOnTop')) return;
    const b = orb.getBounds();
    const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'janela-frente.ps1'), process.pid, b.x, b.y, b.width, b.height].map(String);
    let p;
    try { p = spawn('powershell.exe', args, { windowsHide: true }); } catch { return; }
    processo = p;
    let buf = '';
    p.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (l === '1' || l === '0') toOrb('coberto', l === '1' && !store.get('alwaysOnTop'));
      }
    });
    p.on('error', () => { if (processo === p) processo = null; });
    p.on('exit', () => { if (processo === p) { processo = null; toOrb('coberto', false); } });
  }

  return { vigiar, parar, encerrar };
}

module.exports = { criarVigia };
