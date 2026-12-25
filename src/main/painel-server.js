'use strict';

/*
 * Servidor local dos painéis do avatar (CPU, RAM, GPU, temperaturas, bitcoin, dólar).
 * Escuta só em 127.0.0.1:8124, que é o endereço que avatar-rosto.html consulta.
 * Rotas: /api/sistema, /api/cotacoes
 */

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const { execFile } = require('node:child_process');

const HOST = '127.0.0.1';
const PORT = 8124;

let server = null;

/* ------------------------------------------------------------------ */
/* Utilitários                                                        */
/* ------------------------------------------------------------------ */
async function pegarJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(6000), headers: { 'user-agent': 'jarvis-hibrido-paineis' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

function rodarCmd(cmd, args, ms = 5000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: ms, windowsHide: true }, (err, out) => resolve(err ? null : String(out)));
  });
}

/* ------------------------------------------------------------------ */
/* Cotações (bitcoin em dólar, dólar em reais)                        */
/* ------------------------------------------------------------------ */
let cotacoesCache = { ts: 0, data: null };

async function getCotacoes() {
  if (cotacoesCache.data && Date.now() - cotacoesCache.ts < 10000) return cotacoesCache.data;
  const out = { btcUsd: null, btcVar: null, usdBrl: null, usdVar: null, ts: Date.now() };
  try {
    const b = await pegarJson('https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT');
    out.btcUsd = Number(b.lastPrice);
    out.btcVar = Number(b.priceChangePercent);
  } catch {
    try {
      const c = await pegarJson('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true');
      out.btcUsd = c.bitcoin.usd;
      out.btcVar = c.bitcoin.usd_24h_change;
    } catch { /* sem valor */ }
  }
  try {
    const d = await pegarJson('https://economia.awesomeapi.com.br/json/last/USD-BRL');
    out.usdBrl = Number(d.USDBRL.bid);
    out.usdVar = Number(d.USDBRL.pctChange);
  } catch {
    try {
      const e = await pegarJson('https://open.er-api.com/v6/latest/USD');
      out.usdBrl = e.rates.BRL;
    } catch { /* sem valor */ }
  }
  const old = cotacoesCache.data;
  if (old) {
    if (out.btcUsd == null) { out.btcUsd = old.btcUsd; out.btcVar = old.btcVar; }
    if (out.usdBrl == null) { out.usdBrl = old.usdBrl; out.usdVar = old.usdVar; }
  }
  cotacoesCache = { ts: Date.now(), data: out };
  return out;
}

/* ------------------------------------------------------------------ */
/* Sistema (processador, RAM, placa de vídeo, temperaturas)           */
/* ------------------------------------------------------------------ */
let cpuAnt = null;
function amostraCpu() {
  let idle = 0;
  let total = 0;
  for (const c of os.cpus()) {
    for (const k in c.times) total += c.times[k];
    idle += c.times.idle;
  }
  return { idle, total };
}

function usoCpu() {
  const a = amostraCpu();
  let pct = null;
  if (cpuAnt && a.total > cpuAnt.total) pct = (1 - (a.idle - cpuAnt.idle) / (a.total - cpuAnt.total)) * 100;
  cpuAnt = a;
  return pct;
}

// Uso da GPU como o Gerenciador de Tarefas mostra (todas as placas, todos os programas).
// O nvidia-smi só enxerga a RTX; quando o trabalho está na placa integrada ele fica em 0%.
let usoGpuWinCache = { ts: 0, v: null };
async function lerUsoGpuWindows() {
  if (Date.now() - usoGpuWinCache.ts < 2500) return usoGpuWinCache.v;
  usoGpuWinCache.ts = Date.now();   // evita rodar duas consultas ao mesmo tempo
  const out = await rodarCmd(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "$m = Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Group-Object { $_.Name -replace '^pid_\\d+_','' } | ForEach-Object { ($_.Group | Measure-Object UtilizationPercentage -Sum).Sum } | Measure-Object -Maximum; [math]::Round([double]$m.Maximum)",
    ],
    6000,
  );
  const n = out ? parseFloat(out.trim().replace(',', '.')) : NaN;
  const v = isFinite(n) ? Math.max(0, Math.min(100, n)) : usoGpuWinCache.v;
  usoGpuWinCache = { ts: Date.now(), v };
  return v;
}

let gpuCache = { ts: 0, d: null };
async function lerGpu() {
  if (Date.now() - gpuCache.ts < 1500) return gpuCache.d;
  const [out, usoWin] = await Promise.all([
    rodarCmd('nvidia-smi', [
      '--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu',
      '--format=csv,noheader,nounits',
    ]),
    lerUsoGpuWindows(),
  ]);
  let d = gpuCache.d;
  if (out) {
    const p = out.trim().split('\n')[0].split(',').map((s) => s.trim());
    if (p.length >= 5 && isFinite(Number(p[1]))) {
      d = {
        nome: p[0].replace(/NVIDIA GeForce |Laptop GPU/g, '').trim(),
        uso: typeof usoWin === 'number' ? usoWin : Number(p[1]),
        usoNvidia: Number(p[1]),
        memUsada: Number(p[2]) / 1024,
        memTotal: Number(p[3]) / 1024,
        temp: Number(p[4]),
      };
    }
  }
  gpuCache = { ts: Date.now(), d };
  return d;
}

// Sensores térmicos do Windows (não precisa ser administrador). Atualiza a cada 8 s.
let tempsCache = { ts: 0, cpu: null, pc: null };
async function lerTemperaturas() {
  if (Date.now() - tempsCache.ts < 8000) return { tempCpu: tempsCache.cpu, tempPc: tempsCache.pc };
  const ps = [
    '$tz = @(Get-CimInstance Win32_PerfFormattedData_Counters_ThermalZoneInformation -ErrorAction SilentlyContinue | ForEach-Object { [PSCustomObject]@{ n = [string]$_.Name; t = [double]$_.HighPrecisionTemperature } })',
    '$hm = @()',
    'foreach ($ns in @("root/LibreHardwareMonitor", "root/OpenHardwareMonitor")) { $hm += @(Get-CimInstance -Namespace $ns -ClassName Sensor -Filter "SensorType=\'Temperature\'" -ErrorAction SilentlyContinue | ForEach-Object { [PSCustomObject]@{ n = [string]$_.Name; p = [string]$_.Parent; v = [double]$_.Value } }) }',
    '[PSCustomObject]@{ tz = $tz; hm = $hm } | ConvertTo-Json -Depth 3 -Compress',
  ].join('; ');
  const out = await rodarCmd('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], 8000);
  let cpu = tempsCache.cpu;
  let pc = tempsCache.pc;
  if (out) {
    try {
      const parsed = JSON.parse(out.trim());
      const hm = Array.isArray(parsed.hm) ? parsed.hm : parsed.hm ? [parsed.hm] : [];
      const tz = Array.isArray(parsed.tz) ? parsed.tz : parsed.tz ? [parsed.tz] : [];

      const hmCpu = hm.find((s) => /cpu|package|core|tctl|tdie/i.test(`${s.n} ${s.p}`) && isFinite(s.v) && s.v >= 15 && s.v <= 115);
      const hmSys = hm.find((s) => /system|motherboard|mainboard|chipset|pch|ambient|acpi/i.test(`${s.n} ${s.p}`) && isFinite(s.v) && s.v >= 15 && s.v <= 115);

      const zonas = tz
        .map((z) => ({ n: String(z.n || ''), c: isFinite(Number(z.t)) && Number(z.t) > 2000 ? Number(z.t) / 10 - 273.15 : NaN }))
        .filter((z) => isFinite(z.c) && z.c >= 15 && z.c <= 115);

      if (hmCpu) {
        cpu = hmCpu.v;
      } else if (zonas.length > 0) {
        const tzCpu = zonas.find((z) => /cpu|proc|pkg|core/i.test(z.n));
        cpu = tzCpu ? tzCpu.c : Math.max(...zonas.map((z) => z.c));
      }

      if (hmSys) {
        pc = hmSys.v;
      } else if (zonas.length > 1) {
        const tzSys = zonas.find((z) => !/cpu|proc|pkg|core/i.test(z.n));
        pc = tzSys ? tzSys.c : Math.min(...zonas.map((z) => z.c));
      } else {
        pc = null;
      }
    } catch { /* mantém cache anterior */ }
  }
  tempsCache = { ts: Date.now(), cpu, pc };
  return { tempCpu: cpu, tempPc: pc };
}

let sisCache = { ts: 0, d: null };
let sisEmVoo = null;
async function getSistema() {
  if (sisCache.d && Date.now() - sisCache.ts < 1500) return sisCache.d;
  if (sisEmVoo) return sisEmVoo;
  sisEmVoo = (async () => {
    try {
      if (!cpuAnt) {
        usoCpu();
        await new Promise((r) => setTimeout(r, 400));
      }
      const cpu = usoCpu();
      const total = os.totalmem();
      const livre = os.freemem();
      const [gpu, temps] = await Promise.all([lerGpu(), lerTemperaturas()]);
      let disco = null;
      try {
        const drive = (process.env.SystemDrive || 'C:').replace(/\\+$/, '');
        const s = fs.statfsSync(`${drive}\\`);
        const totalGb = (s.blocks * s.bsize) / 2 ** 30;
        const livreGb = (s.bavail * s.bsize) / 2 ** 30;
        disco = { unidade: drive, livreGb, totalGb, uso: totalGb > 0 ? (1 - livreGb / totalGb) * 100 : 0 };
      } catch { /* sem leitura de disco */ }
      const modelo = (os.cpus()[0] && os.cpus()[0].model) || '';
      const d = {
        cpu: {
          uso: cpu,
          modelo: (modelo.match(/i\d-\w+/) || [modelo.replace(/\(R\)|\(TM\)/g, '').trim()])[0],
          threads: os.cpus().length,
        },
        ram: { usada: (total - livre) / 2 ** 30, total: total / 2 ** 30, uso: (1 - livre / total) * 100 },
        disco,
        gpu,
        tempCpu: temps.tempCpu,
        tempPc: temps.tempPc,
        ts: Date.now(),
      };
      sisCache = { ts: Date.now(), d };
      return d;
    } finally {
      sisEmVoo = null;
    }
  })();
  return sisEmVoo;
}

/* ------------------------------------------------------------------ */
/* Servidor HTTP                                                      */
/* ------------------------------------------------------------------ */
const ROTAS = {
  '/api/sistema': getSistema,
  '/api/cotacoes': getCotacoes,
};

function responder(res, status, corpo) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
  });
  res.end(JSON.stringify(corpo));
}

function iniciarPainelServer() {
  if (server) return server;
  server = http.createServer(async (req, res) => {
    const caminho = String(req.url || '').split('?')[0];
    const rota = ROTAS[caminho];
    if (req.method !== 'GET' || !rota) return responder(res, 404, { error: 'Rota nao encontrada.' });
    try {
      responder(res, 200, await rota());
    } catch (error) {
      responder(res, 500, { error: error && error.message ? error.message : String(error) });
    }
  });
  server.on('error', (error) => {
    // Porta ocupada (ex.: outro servidor já rodando): o app segue sem derrubar nada.
    console.warn('[painel-server]', error && error.message ? error.message : error);
    server = null;
  });
  server.listen(PORT, HOST);
  return server;
}

function pararPainelServer() {
  if (!server) return;
  try { server.close(); } catch { /* ignore */ }
  server = null;
}

module.exports = { iniciarPainelServer, pararPainelServer };
