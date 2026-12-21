'use strict';
// Apertar para falar pelo teclado: segurar Seta para cima + Seta para baixo ao mesmo tempo.
// Um vigia pequeno do Windows (PowerShell) so OBSERVA as teclas; as setas continuam funcionando nos outros programas.
const { spawn } = require('child_process');

const SCRIPT = [
  "Add-Type -MemberDefinition '[DllImport(\"user32.dll\")] public static extern short GetAsyncKeyState(int vKey);' -Name K -Namespace W",
  '$prev = $false',
  'while ($true) {',
  '  $u = ([W.K]::GetAsyncKeyState(0x26) -band 0x8000) -ne 0',
  '  $d = ([W.K]::GetAsyncKeyState(0x28) -band 0x8000) -ne 0',
  '  $now = $u -and $d',
  '  if ($now -ne $prev) {',
  '    $prev = $now',
  "    [Console]::Out.WriteLine($(if ($now) { '1' } else { '0' }))",
  '    [Console]::Out.Flush()',
  '  }',
  '  Start-Sleep -Milliseconds 25',
  '}'
].join('\n');

function criarTeclasMic(onMudar, log = () => {}) {
  let proc = null;
  let apertado = false;
  let resto = '';

  function definir(valor) {
    if (valor === apertado) return;
    apertado = valor;
    try { onMudar(valor); } catch (e) { log('teclas-mic', e && e.message); }
  }

  function iniciar() {
    if (proc || process.platform !== 'win32') return;
    const codificado = Buffer.from(SCRIPT, 'utf16le').toString('base64');
    proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', codificado], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore']
    });
    proc.stdout.on('data', (dados) => {
      resto += dados.toString();
      const linhas = resto.split(/\r?\n/);
      resto = linhas.pop();
      for (const linha of linhas) {
        const t = linha.trim();
        if (t === '1') definir(true);
        else if (t === '0') definir(false);
      }
    });
    proc.on('error', (e) => { log('teclas-mic', e.message); proc = null; });
    proc.on('exit', () => { proc = null; definir(false); });
  }

  function parar() {
    const p = proc;
    proc = null;
    resto = '';
    if (p) { try { p.kill(); } catch (_) {} }
    definir(false);
  }

  return { iniciar, parar };
}

module.exports = { criarTeclasMic };
