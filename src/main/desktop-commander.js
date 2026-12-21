'use strict';

// Desktop Commander: o executor que roda ações no computador.
// Aqui ficam só as regras de iniciar, parar e mostrar o console de diagnóstico.

const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFile, execFileSync } = require('child_process');

const LANCADOR = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
  'DesktopCommander', 'Remote', 'DesktopCommander-Remote.cmd'
);
const INSTALADOR_REMOTO = 'irm -ErrorAction Stop https://raw.githubusercontent.com/wonderwhy-er/DesktopCommanderMCP/main/scripts/remote/remote-windows.ps1 | iex';

// Procura o Desktop Commander já instalado no cache do npm e o node.exe para rodá-lo direto, sem PowerShell.
function encontrarLocal() {
  if (process.platform !== 'win32') return null;
  const rel = path.join('@wonderwhy-er', 'desktop-commander', 'dist', 'index.js');
  const candidatos = [];
  if (process.env.APPDATA) {
    const p = path.join(process.env.APPDATA, 'npm', 'node_modules', rel);
    if (fs.existsSync(p)) candidatos.push({ path: p, mtime: 0 });
  }
  if (process.env.LOCALAPPDATA) {
    const npxDir = path.join(process.env.LOCALAPPDATA, 'npm-cache', '_npx');
    try {
      for (const sub of fs.readdirSync(npxDir)) {
        const p = path.join(npxDir, sub, 'node_modules', rel);
        if (fs.existsSync(p)) {
          let mtime = 0;
          try { mtime = fs.statSync(p).mtimeMs; } catch {}
          candidatos.push({ path: p, mtime });
        }
      }
    } catch {}
  }
  candidatos.sort((a, b) => b.mtime - a.mtime);
  if (!candidatos.length) return null;

  const nodeCandidatos = [
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'nodejs', 'node.exe'),
    'C:\\Program Files\\nodejs\\node.exe',
    process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'nodejs', 'node.exe')
  ].filter(Boolean);
  let nodeExe = nodeCandidatos.find((p) => fs.existsSync(p)) || '';
  if (!nodeExe && process.env.PATH) {
    for (const dir of process.env.PATH.split(path.delimiter)) {
      const cand = path.join(dir, 'node.exe');
      if (dir && fs.existsSync(cand)) { nodeExe = cand; break; }
    }
  }
  if (!nodeExe) return null;
  return { node: nodeExe, entry: candidatos[0].path };
}

// pastaDeDados: função que devolve a pasta onde o log é gravado (userData do Electron).
function criarDesktopCommander({ pastaDeDados, log, notify }) {
  let processo = null;
  const arquivoLog = () => path.join(pastaDeDados(), 'desktop-commander.log');

  function iniciar(visivel = false) {
    if (process.platform !== 'win32') return;
    if (processo && !processo.killed) return;
    try {
      const dcCwd = fs.existsSync(path.dirname(LANCADOR)) ? path.dirname(LANCADOR) : os.homedir();
      const local = encontrarLocal();
      let comando;
      if (local) {
        fs.mkdirSync(path.dirname(arquivoLog()), { recursive: true });
        const logFd = fs.openSync(arquivoLog(), 'w');
        try {
          comando = spawn(local.node, [local.entry, 'remote'], {
            cwd: dcCwd, windowsHide: !visivel, stdio: ['ignore', logFd, logFd]
          });
        } finally {
          try { fs.closeSync(logFd); } catch {}
        }
        log('desktop commander', 'iniciado direto pelo Node (sem PowerShell)');
      } else {
        const logFile = arquivoLog().replace(/'/g, "''");
        comando = spawn('powershell.exe', [
          '-NoProfile',
          ...(visivel ? [] : ['-WindowStyle', 'Hidden']),
          '-Command',
          `$ErrorActionPreference='Continue'; & { ${INSTALADOR_REMOTO} } *>> '${logFile}'`
        ], {
          // NÃO usar detached:true no Windows: o PowerShell sai com código 0 sem executar nada.
          cwd: dcCwd, windowsHide: !visivel, stdio: 'ignore'
        });
        log('desktop commander', 'launcher PowerShell iniciado (cache local não encontrado)');
      }
      processo = comando;
      // O launcher oculto não abre console; o modo visível é só para diagnóstico.
      processo.on('error', (e) => { log('desktop commander erro spawn', e.message); processo = null; });
      processo.on('exit', (code) => { log('desktop commander encerrou, código', code); if (processo === comando) processo = null; });
      processo.unref();
    } catch (err) {
      log('desktop commander erro', err.message);
    }
  }

  // Encerra só o Desktop Commander que o próprio Jarvis iniciou (launcher + npx + node), nunca um aberto à mão.
  function parar(sincrono = false) {
    const p = processo;
    processo = null;
    if (!p || !p.pid || process.platform !== 'win32') return;
    try {
      const args = ['/PID', String(p.pid), '/T', '/F'];
      if (sincrono) {
        execFileSync('taskkill', args, { windowsHide: true, stdio: 'ignore', timeout: 4000 });
        log('desktop commander', 'encerrado ao sair');
      } else {
        execFile('taskkill', args, { windowsHide: true }, (err) => log('desktop commander', err ? 'taskkill: ' + err.message : 'encerrado ao desativar'));
      }
    } catch (err) {
      log('desktop commander parar erro', err.message);
    }
  }

  function abrirDiagnostico() {
    if (!processo || processo.killed) {
      notify('Desktop Commander', 'Ele ainda não está ativo. Ative a sessão do Jarvis primeiro.');
      return;
    }
    try {
      const logFile = arquivoLog().replace(/'/g, "''");
      const comando = `Write-Host 'Desktop Commander — log da sessão ativa' -ForegroundColor Cyan; Write-Host 'Feche esta janela para ocultar novamente.' -ForegroundColor DarkGray; if(Test-Path -LiteralPath '${logFile}'){ Get-Content -LiteralPath '${logFile}' -Wait } else { Write-Host 'Aguardando o primeiro log...' -ForegroundColor Yellow; while(!(Test-Path -LiteralPath '${logFile}')){ Start-Sleep -Milliseconds 500 }; Get-Content -LiteralPath '${logFile}' -Wait }`;
      spawn('powershell.exe', ['-NoProfile', '-NoExit', '-Command', comando], {
        cwd: path.dirname(LANCADOR), windowsHide: false, stdio: 'ignore'
      }).unref();
    } catch (err) {
      log('desktop commander diagnóstico erro', err.message);
    }
  }

  return { iniciar, parar, abrirDiagnostico };
}

module.exports = { criarDesktopCommander, encontrarLocal };
