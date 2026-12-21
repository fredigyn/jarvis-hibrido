'use strict';
// Mantém a janela do Jarvis no fundo da tela: atrás das outras janelas, logo acima do papel de parede.
// O Electron só tem "sempre no topo"; para mandar para o fundo no Windows é SetWindowPos(HWND_BOTTOM).
// Um PowerShell pequeno fica ouvindo (stdin) e recebe o HWND da janela a cada pedido.
const { spawn } = require('child_process');

// HWND_BOTTOM = 1; SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE = 0x13 (não muda tamanho, posição nem foco).
const SCRIPT = [
  "Add-Type -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool SetWindowPos(IntPtr h, IntPtr depois, int x, int y, int cx, int cy, uint flags);' -Name Fundo -Namespace Jarvis",
  'while ($true) {',
  '  $linha = [Console]::In.ReadLine()',
  '  if ($null -eq $linha) { break }',
  '  try { $h = [IntPtr][long]$linha; [Jarvis.Fundo]::SetWindowPos($h, [IntPtr]1, 0, 0, 0, 0, 0x13) | Out-Null } catch {}',
  '}'
].join('\n');

function criarFundo(log = () => {}) {
  let proc = null;
  let avisou = false;

  function iniciar() {
    if (proc || process.platform !== 'win32') return;
    const codificado = Buffer.from(SCRIPT, 'utf16le').toString('base64');
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', codificado], {
      windowsHide: true,
      stdio: ['pipe', 'ignore', 'ignore']
    });
    proc = p;
    p.on('error', (e) => { if (!avisou) { avisou = true; log('fundo', e.message); } if (proc === p) proc = null; });
    p.on('exit', () => { if (proc === p) proc = null; });
  }

  function handle(win) {
    const b = win.getNativeWindowHandle();
    return b.length >= 8 ? b.readBigUInt64LE(0).toString() : String(b.readUInt32LE(0));
  }

  // Sempre que a janela aparece ou ganha foco o Windows a levanta; por isso o app chama de novo.
  function mandar(win) {
    if (process.platform !== 'win32' || !win || win.isDestroyed()) return;
    iniciar();
    if (!proc) return;
    try { proc.stdin.write(handle(win) + '\n'); }
    catch (e) { if (!avisou) { avisou = true; log('fundo', e.message); } }
  }

  function parar() {
    const p = proc;
    proc = null;
    if (p) { try { p.kill(); } catch {} }
  }

  return { mandar, parar };
}

module.exports = { criarFundo };
