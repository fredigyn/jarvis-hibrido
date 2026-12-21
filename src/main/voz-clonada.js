'use strict';
/*
 * Voz clonada do Jarvis (XTTS).
 * - Liga e desliga o servidor de voz que fica em C:\JARVIS-HIBRIDO-VOZ-CLONADA\voz-xtts
 *   (a pasta antiga C:\OPEN-JARVIS-VOZ-CLONADA também é aceita, se existir).
 * - O Gemini continua sendo o "cérebro": a gente ignora o áudio dele e fala o TEXTO da resposta
 *   com a voz clonada, frase por frase, em fila.
 * - O áudio do servidor (PCM 16 bits, 24 kHz, mono) é do mesmo formato do áudio do Gemini,
 *   então vai para a tela do orbe pelo mesmo caminho e o orbe anima normalmente.
 * Se o servidor não estiver pronto, a resposta daquele turno sai com a voz do Gemini (nada quebra).
 */
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const RAIZ = process.env.VOZ_RAIZ || [
  'C:\\JARVIS-HIBRIDO-VOZ-CLONADA',
  'C:\\OPEN-JARVIS-VOZ-CLONADA' // instalação anterior: continua funcionando sem mover nada
].find((p) => fs.existsSync(path.join(p, 'voz-xtts'))) || 'C:\\JARVIS-HIBRIDO-VOZ-CLONADA';
const PYTHON = path.join(RAIZ, 'voz-xtts', 'venv', 'Scripts', 'python.exe');
const SCRIPT = path.join(RAIZ, 'voz-xtts', process.env.VOZ_SERVIDOR === 'novo' ? 'servidor-voz-novo.py' : 'servidor-voz.py');
const LOG = path.join(RAIZ, 'voz-xtts', 'log-servidor-app.txt');
const BASE_PADRAO = 'http://127.0.0.1:8130';

// Texto que o XTTS não deve ler em voz alta (marcas, links, símbolos, emojis).
function limpar(texto) {
  return String(texto || '')
    .replace(/<[^>]*>|\{[^}]*\}/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#>~|]+/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

class VozClonada {
  /**
   * @param {object} o
   * @param {(base64:string)=>void} o.onAudio  recebe cada pedaço de áudio já pronto para tocar
   * @param {(...a:any[])=>void} [o.log]
   * @param {string} [o.base]           endereço do servidor (padrão: localhost:8130)
   * @param {boolean} [o.semServidor]   não liga o programa Python (usado nos testes)
   */
  constructor({ onAudio, log = () => {}, base = BASE_PADRAO, semServidor = false }) {
    this.onAudio = onAudio;
    this.log = log;
    this.base = base;
    this.semServidor = semServidor;
    this.enabled = false;
    this.ready = false;
    this.failCount = 0;
    this.child = null;
    this.timer = null;
    this.gen = 0;
    this.ctl = null;
    this.queue = [];
    this.running = false;
    this.pending = '';
    this.turnText = '';
    this.turnDecided = null;
    this.flushTimer = null;
    this.playEndMs = 0;
    this.ritmoEma = 1.5;
  }

  // ---------- servidor ----------
  setEnabled(on) {
    on = !!on;
    if (on === this.enabled) return;
    this.enabled = on;
    if (on) {
      this.launch().catch((e) => this.log('voz-clonada ligar', e.message));
      this.check();
      this.timer = setInterval(() => this.check(), 2000);
    } else {
      clearInterval(this.timer);
      this.timer = null;
      this.stop();
      this.ready = false;
      this.kill();
    }
  }

  async check() {
    try {
      const r = await fetch(this.base + '/saude', { signal: AbortSignal.timeout(2000) });
      const ok = !!(await r.json()).pronto;
      if (ok) { this.ready = true; this.failCount = 0; }
      else if (++this.failCount >= 2) this.ready = false;
    } catch {
      if (++this.failCount >= 2) this.ready = false;
    }
  }

  async serverAnswers() {
    try {
      const r = await fetch(this.base + '/saude', { signal: AbortSignal.timeout(1500) });
      return r.ok;
    } catch { return false; }
  }

  async launch() {
    if (this.semServidor || this.child) return;
    if (await this.serverAnswers()) return; // já tem um servidor rodando (outro app): reaproveita
    if (!fs.existsSync(PYTHON) || !fs.existsSync(SCRIPT)) {
      this.log('voz-clonada: arquivos do servidor não encontrados em', RAIZ);
      return;
    }
    const fd = fs.openSync(LOG, 'a');
    this.child = spawn(PYTHON, [SCRIPT], {
      cwd: RAIZ,
      windowsHide: true,
      stdio: ['ignore', fd, fd],
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
    });
    this.child.on('exit', () => { this.child = null; });
    this.child.on('error', (e) => { this.log('voz-clonada erro', e.message); this.child = null; });
  }

  kill() {
    if (!this.child) return;
    const pid = this.child.pid;
    this.child = null;
    try { execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => {}); } catch {}
  }

  shutdown() {
    clearInterval(this.timer);
    this.timer = null;
    this.stop();
    this.kill();
  }

  // ---------- fala ----------
  /** Decide, uma vez por resposta, se esta resposta sai com a voz clonada. */
  useForTurn() {
    if (this.turnDecided === null) this.turnDecided = this.enabled && this.ready;
    return this.turnDecided;
  }

  /** Recebe pedaços do texto que o Gemini está falando. */
  feed(text) {
    if (!text || !this.useForTurn()) return;
    const before = this.turnText;
    // Alguns pedaços chegam acumulados (texto inteiro até agora); outros, só o trecho novo.
    this.turnText = before.length >= 12 && text.startsWith(before) ? text : before + text;
    this.pending += this.turnText.slice(before.length);
    this.drain(false);
  }

  drain(final) {
    clearTimeout(this.flushTimer);
    this.flushTimer = null;
    let m;
    // Frases completas (. ! ? …) ou quebras de linha.
    while ((m = /[.!?\u2026]+["\u201d')\]]*(?:\s+|\n+)|\n+/.exec(this.pending))) {
      const end = m.index + m[0].length;
      this.enqueue(this.pending.slice(0, end));
      this.pending = this.pending.slice(end);
    }
    // Frase longa demais: corta numa vírgula para não ficar esperando quando a folga de áudio está curta.
    while (!final) {
      const folgaMs = Math.max(0, this.playEndMs - performance.now());
      const poucoFolego = (!this.running && this.queue.length === 0) || (this.queue.length === 0 && folgaMs < 1800);
      const minTotal = poucoFolego ? 55 : 130;
      const minLeft = poucoFolego ? 20 : 55;
      if (this.pending.length < minTotal) break;
      const clause = /[,;:\u2014]\s+/.exec(this.pending.slice(minLeft));
      if (clause) {
        const end = minLeft + clause.index + clause[0].length;
        this.enqueue(this.pending.slice(0, end));
        this.pending = this.pending.slice(end);
        continue;
      }
      if (poucoFolego && this.pending.length >= 150) {
        const space = /\s+/.exec(this.pending.slice(85));
        if (space) {
          const end = 85 + space.index + space[0].length;
          this.enqueue(this.pending.slice(0, end));
          this.pending = this.pending.slice(end);
          continue;
        }
      }
      break;
    }
    if (final) {
      this.enqueue(this.pending);
      this.pending = '';
    } else if (/[^\d][.!?\u2026]["\u201d')\]]*$/.test(this.pending)) {
      // Frase que acabou sem espaço depois: não espera o fim da resposta, manda em 120 ms.
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null;
        if (this.pending && this.turnDecided) this.drain(true);
      }, 120);
    }
  }

  enqueue(sentence) {
    const text = limpar(sentence);
    if (!/[\p{L}\p{N}]/u.test(text)) return;
    this.queue.push(text);
    this.run();
  }

  async run() {
    if (this.running) return;
    this.running = true;
    const myGen = this.gen;
    while (this.queue.length && myGen === this.gen) {
      await this.speak(this.queue.shift(), myGen);
    }
    if (myGen === this.gen) this.running = false;
  }

  async speak(text, gen) {
    const ctl = new AbortController();
    this.ctl = ctl;
    try {
      const resp = await fetch(this.base + '/falar-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto: text }),
        signal: ctl.signal
      });
      if (!resp.ok) throw new Error('http ' + resp.status);
      this.ready = true;
      this.failCount = 0;
      const reader = resp.body.getReader();
      let buf = Buffer.alloc(0);
      const reqStart = performance.now();
      let firstChunkAt = 0;
      let firstChunkMs = 0;
      let bytesDepois = 0;
      let bytesSent = 0;
      const send = (force) => {
        const now = performance.now();
        const folgaMs = Math.max(0, this.playEndMs - now);
        if (!force) {
          // Se o 1º bloco atrasou (>750 ms) ou o ritmo recente caiu abaixo do tempo real (<1.02x),
          // segura um colchão curto (máx. 1,2 s) para não faltar áudio no meio da frase.
          let precisaMs = 0;
          if (this.ritmoEma < 1.02) {
            const estRestoSec = Math.max(0.8, text.length / 13 - bytesSent / 48000);
            precisaMs = Math.min(1250, Math.round(estRestoSec * (1.05 - this.ritmoEma) * 1000) + 250);
          } else if (firstChunkMs > 750) {
            precisaMs = 700;
          }
          if (precisaMs > 0 && folgaMs < precisaMs && buf.length < 57600 && (now - firstChunkAt) < 1200) {
            return;
          }
        }
        const min = force ? 2 : (folgaMs >= 200 ? 2400 : 4800);
        if (buf.length < min) return;
        const even = buf.length & ~1; // áudio de 16 bits: sempre pares de bytes
        if (even < 2) return;
        const out = buf.subarray(0, even);
        buf = Buffer.from(buf.subarray(even));
        if (gen === this.gen) {
          bytesSent += out.length;
          this.onAudio(out.toString('base64'));
          this.playEndMs = Math.max(this.playEndMs, now + 120) + out.length / 48; // 48 bytes = 1 ms
        }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (gen !== this.gen) { try { await reader.cancel(); } catch {} return; }
        if (value && value.length) {
          const now = performance.now();
          if (!firstChunkAt) {
            firstChunkAt = now;
            firstChunkMs = firstChunkAt - reqStart;
          } else {
            bytesDepois += value.length;
            const elapsedSec = (now - firstChunkAt) / 1000;
            if (elapsedSec >= 0.2) {
              const ritmoAtual = (bytesDepois / 48000) / elapsedSec;
              this.ritmoEma = Math.max(0.35, Math.min(2.5, this.ritmoEma * 0.45 + ritmoAtual * 0.55));
            }
          }
          buf = Buffer.concat([buf, Buffer.from(value)]);
          send(false);
        }
        if (done) { send(true); break; }
      }
    } catch (e) {
      if (gen === this.gen && !(e && e.name === 'AbortError')) {
        this.log('voz-clonada falhou:', e && e.message);
        this.failCount = 2;
        this.ready = false;
      }
    } finally {
      if (this.ctl === ctl) this.ctl = null;
    }
  }

  /**
   * Fala um texto que não veio do Gemini (ex.: a resposta do ChatGPT, lida enquanto ainda aparece na página).
   * O texto deve chegar em pedaços que terminam com quebra de linha; cada frase entra na fila na hora.
   * Retorna false se a voz clonada não estiver pronta (aí quem chamou deve usar o caminho normal).
   */
  falarDireto(texto) {
    if (!this.enabled || !this.ready) return false;
    this.turnDecided = true;
    this.pending += String(texto || '');
    this.drain(false);
    return true;
  }

  /** Fim da resposta do Gemini: fala o que sobrou. */
  endTurn() {
    clearTimeout(this.flushTimer);
    this.flushTimer = null;
    if (this.turnDecided) this.drain(true);
    this.turnText = '';
    this.pending = '';
    this.turnDecided = null;
  }

  /** Corta tudo na hora (usuário falou por cima, ou a conversa acabou). */
  stop() {
    this.gen += 1;
    clearTimeout(this.flushTimer);
    this.flushTimer = null;
    if (this.ctl) { try { this.ctl.abort(); } catch {} }
    this.ctl = null;
    this.queue = [];
    this.pending = '';
    this.turnText = '';
    this.turnDecided = null;
    this.running = false;
    this.playEndMs = 0;
  }
}

module.exports = { VozClonada, limpar };
