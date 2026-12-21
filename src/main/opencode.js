'use strict';
// Cliente do servidor local do OpenCode. Fala a API v2 (/api/...) e a v1 (/session...).
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

function dirs(env = process.env, home = os.homedir()) {
  return {
    state: path.join(env.XDG_STATE_HOME || path.join(home, '.local', 'state'), 'opencode'),
    config: path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'opencode'),
    data: path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'opencode')
  };
}

/** Lista de servidores candidatos, do mais provável ao menos provável. */
function candidates(manual, env, home) {
  const out = [];
  const add = (url, password) => {
    if (!url) return;
    url = String(url).replace(/\/+$/, '').replace('//0.0.0.0', '//127.0.0.1');
    if (!out.some((c) => c.url === url && c.password === password)) out.push({ url, password: password || '' });
  };
  if (manual && manual.url) { add(manual.url, manual.password); return out; }

  const d = dirs(env, home);
  let files = [];
  try { files = fs.readdirSync(d.state).filter((f) => /^(service|server).*\.json$/i.test(f)); } catch {}
  for (const f of files) {
    const rec = readJson(path.join(d.state, f));
    if (rec) add(rec.url || (rec.urls && rec.urls[0]), rec.password);
  }
  const cfg = readJson(path.join(d.config, 'service.json')) || {};
  for (const port of [cfg.port, 28894, 49374, 4096].filter(Boolean)) add(`http://127.0.0.1:${port}`, cfg.password);
  return out;
}

function authHeaders(password) {
  return password ? { Authorization: 'Basic ' + Buffer.from(`opencode:${password}`).toString('base64') } : {};
}

// A interface web do OpenCode guarda o servidor na rota /server/<chave>/session/<id>,
// onde a chave é o endereço do servidor em base64 (sem "=" no fim).
function serverKey(url) {
  return Buffer.from(String(url || '').replace(/\/+$/, '')).toString('base64').replace(/=+$/, '');
}

function sessionUrl(server, sessionId) {
  const base = String(server || '').replace(/\/+$/, '');
  if (!base) return '';
  return sessionId
    ? `${base}/server/${serverKey(base)}/session/${encodeURIComponent(sessionId)}`
    : `${base}/`;
}

class HttpError extends Error {
  constructor(status, body, url) {
    super(`OpenCode respondeu ${status} em ${url}: ${String(body).slice(0, 300)}`);
    this.status = status;
  }
}

async function request(server, method, route, body, timeout = 30000) {
  const res = await fetch(server.url + route, {
    method,
    headers: { ...authHeaders(server.password), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout)
  });
  const text = await res.text();
  if (!res.ok) throw new HttpError(res.status, text, route);
  if (!text) return null;
  try { return JSON.parse(text); } catch { throw new HttpError(res.status, 'resposta não é JSON', route); }
}

async function probe(c) {
  for (const [api, route] of [[2, '/api/info'], [1, '/global/health']]) {
    try {
      const body = await request(c, 'GET', route, null, 2500);
      if (body && typeof body === 'object') return { ...c, api };
    } catch {}
  }
  return null;
}

function findCli(env = process.env, home = os.homedir()) {
  const names = process.platform === 'win32' ? ['opencode.exe', 'opencode.cmd', 'opencode-cli.exe'] : ['opencode'];
  const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const folders = [
    ...(env.PATH || env.Path || '').split(path.delimiter),
    path.join(home, '.opencode', 'bin'),
    ...['OpenCode', '@opencode-aidesktop', 'opencode-desktop', path.join('Programs', 'OpenCode'), path.join('Programs', '@opencode-aidesktop')]
      .flatMap((p) => [path.join(local, p), path.join(local, p, 'resources')])
  ];
  for (const folder of folders.filter(Boolean)) {
    for (const name of names) {
      const file = path.join(folder, name);
      if (fs.existsSync(file)) return file;
    }
  }
  return null;
}

class OpenCode {
  constructor(getManual) {
    this.getManual = getManual;
    this.server = null;
    this.child = null;
    this.queue = Promise.resolve();
  }

  async connect({ allowStart = true } = {}) {
    if (this.server && (await probe(this.server))) return this.server;
    this.server = null;
    const manual = this.getManual();
    for (const c of candidates(manual)) {
      const found = await probe(c);
      if (found) return (this.server = found);
    }
    if (allowStart && !(manual && manual.url) && (await this.start())) return this.server;
    throw new Error('Não encontrei o servidor do OpenCode. Abra o OpenCode Desktop e tente de novo.');
  }

  /** Sem servidor no ar: usa o CLI, se existir. */
  async start() {
    const cli = findCli();
    if (!cli) return false;
    const shell = /\.cmd$/i.test(cli);
    const bin = shell ? `"${cli}"` : cli;
    await new Promise((r) => execFile(bin, ['service', 'start'], { shell, timeout: 20000, windowsHide: true }, () => r()));
    for (const c of candidates(null)) {
      const found = await probe(c);
      if (found) return (this.server = found);
    }
    const password = crypto.randomBytes(18).toString('hex');
    this.child = spawn(bin, ['serve', '--hostname', '127.0.0.1', '--port', '4097'], {
      shell, windowsHide: true, stdio: 'ignore',
      env: { ...process.env, OPENCODE_SERVER_PASSWORD: password, OPENCODE_PASSWORD: password }
    });
    this.child.on('error', () => {});
    for (let i = 0; i < 30; i++) {
      await sleep(500);
      const found = await probe({ url: 'http://127.0.0.1:4097', password });
      if (found) return (this.server = found);
    }
    return false;
  }

  dispose() {
    if (!this.child) return;
    if (process.platform === 'win32') execFile('taskkill', ['/pid', String(this.child.pid), '/t', '/f'], () => {});
    else this.child.kill();
    this.child = null;
  }

  async call(method, route, body, timeout) {
    const server = await this.connect();
    return request(server, method, route, body, timeout);
  }

  async listSessions() {
    const { api } = await this.connect();
    const body = await this.call('GET', api === 2 ? '/api/session?limit=30&order=desc' : '/session');
    const list = Array.isArray(body) ? body : (body && body.data) || [];
    return list
      .filter((s) => !s.parentID)
      .map((s) => ({ id: s.id, title: s.title || s.id, updated: (s.time && (s.time.updated || s.time.created)) || 0 }))
      .sort((a, b) => b.updated - a.updated)
      .slice(0, 20);
  }

  async createSession(directory, title = 'Jarvis') {
    const { api } = await this.connect();
    if (api === 1) {
      const q = directory ? `?directory=${encodeURIComponent(directory)}` : '';
      return (await this.call('POST', '/session' + q, { title })).id;
    }
    const location = { directory: directory || os.homedir() };
    let body;
    try {
      body = await this.call('POST', '/api/session', { title, location });
    } catch (err) {
      if (err.status !== 400) throw err;
      body = await this.call('POST', '/api/session', { location });
    }
    return (body.data || body).id;
  }

  /** Envia um prompt e devolve o texto final. Um por vez, para não misturar respostas. */
  prompt(sessionId, text, hooks = {}) {
    const run = this.queue.then(() => this.runPrompt(sessionId, text, hooks));
    this.queue = run.catch(() => {});
    return run;
  }

  async runPrompt(sessionId, text, { onPermission, signal, pollMs = 1200, timeoutMs = 30 * 60000 } = {}) {
    if (signal && signal.aborted) throw new Error('Tarefa cancelada.');
    const { api } = await this.connect();
    const id = encodeURIComponent(sessionId);
    const base = api === 2 ? `/api/session/${id}` : `/session/${id}`;
    const before = new Set((await this.messages(sessionId)).map((m) => m.id));

    let done = false;
    let v1Result = null;
    let v1Error = null;
    if (api === 2) {
      await this.call('POST', `${base}/prompt`, { text });
    } else {
      // Na v1 a chamada só retorna quando o turno termina; permissões são atendidas em paralelo.
      this.call('POST', `${base}/message`, { parts: [{ type: 'text', text }] }, timeoutMs)
        .then((r) => { v1Result = r; }, (e) => { v1Error = e; })
        .finally(() => { done = true; });
    }

    const asked = new Set();
    const deadline = Date.now() + timeoutMs;
    let stable = 0;
    let last = '';
    let failures = 0;
    while (Date.now() < deadline) {
      await sleep(pollMs);
      if (signal && signal.aborted) {
        await this.abort(sessionId);
        throw new Error('Tarefa cancelada.');
      }
      await this.handlePermissions(api, sessionId, asked, onPermission);
      if (api === 1) {
        if (!done) continue;
        if (v1Error) throw v1Error;
        return textOf((v1Result && v1Result.parts) || []);
      }

      let fresh;
      try {
        fresh = (await this.messages(sessionId)).filter((m) => !before.has(m.id));
        failures = 0;
      } catch (err) {
        if (++failures > 5) throw err;
        continue;
      }
      const assistants = fresh.filter((m) => m.type === 'assistant');
      const newest = assistants[0]; // a lista vem da mais nova para a mais antiga
      const idleMarker = fresh.some((m) => m.type === 'idle');
      const finished = newest && (newest.error || (newest.finish && newest.finish !== 'tool-calls'));
      const signature = JSON.stringify(fresh.map((m) => [m.id, m.finish, (m.content || []).length]));
      stable = signature === last ? stable + 1 : 0;
      last = signature;

      if (idleMarker || (finished && stable >= 2 && !(await this.isActive(sessionId)))) {
        if (newest && newest.error) throw new Error(newest.error.message || JSON.stringify(newest.error));
        const answer = assistants.slice().reverse().map((m) => textOf(m.content || [])).filter(Boolean);
        return answer[answer.length - 1] || 'Tarefa concluída, sem resposta em texto.';
      }
    }
    throw new Error('O OpenCode não terminou dentro do tempo limite.');
  }

  async messages(sessionId) {
    const { api } = await this.connect();
    const id = encodeURIComponent(sessionId);
    if (api === 1) {
      const list = await this.call('GET', `/session/${id}/message`);
      return (list || []).map((m) => ({ id: m.info.id }));
    }
    const body = await this.call('GET', `/api/session/${id}/message?limit=100&order=desc`);
    return (body && body.data) || [];
  }

  async isActive(sessionId) {
    try {
      const body = await this.call('GET', '/api/session/active');
      const data = (body && body.data) || body || {};
      if (Array.isArray(data)) return data.some((s) => (s.id || s.sessionID || s) === sessionId);
      return sessionId in data;
    } catch { return false; }
  }

  async handlePermissions(api, sessionId, asked, onPermission) {
    let list = [];
    try {
      const body = await this.call('GET', api === 2 ? `/api/session/${encodeURIComponent(sessionId)}/permission` : '/permission');
      list = Array.isArray(body) ? body : (body && body.data) || [];
    } catch { return; }
    for (const req of list) {
      if (asked.has(req.id) || (req.sessionID && req.sessionID !== sessionId)) continue;
      asked.add(req.id);
      const decision = onPermission ? await onPermission(req) : 'reject';
      const route = api === 2
        ? `/api/session/${encodeURIComponent(sessionId)}/permission/${encodeURIComponent(req.id)}/reply`
        : `/permission/${encodeURIComponent(req.id)}/reply`;
      try {
        await this.call('POST', route, api === 2 ? { decision } : { reply: decision });
      } catch (err) {
        if (err.status !== 400) throw err;
        await this.call('POST', route, api === 2 ? { reply: decision } : { decision });
      }
    }
  }

  async abort(sessionId) {
    const { api } = await this.connect();
    const id = encodeURIComponent(sessionId);
    try { await this.call('POST', api === 2 ? `/api/session/${id}/interrupt` : `/session/${id}/abort`); } catch {}
  }

  /**
   * Arquivos que a sessão alterou (o mesmo que a aba Revisão do OpenCode mostra).
   * Melhor esforço: se o servidor não tiver isso (ou a pasta não for um projeto git), devolve lista vazia.
   */
  async diff(sessionId) {
    let api;
    try { ({ api } = await this.connect({ allowStart: false })); } catch { return []; }
    const id = encodeURIComponent(sessionId);
    const routes = api === 2 ? [`/api/session/${id}/diff`, `/session/${id}/diff`] : [`/session/${id}/diff`];
    for (const route of routes) {
      try {
        const body = await this.call('GET', route, null, 4000);
        const list = Array.isArray(body) ? body : (body && (body.data || body.diffs || body.files)) || [];
        if (!Array.isArray(list)) continue;
        return list.slice(0, 40).map((d) => ({
          file: String(d.file || d.path || d.filename || d.name || '').trim(),
          additions: Number(d.additions || d.added || 0) || 0,
          deletions: Number(d.deletions || d.removed || 0) || 0,
          status: String(d.status || '').toLowerCase()
        })).filter((d) => d.file);
      } catch { /* tenta a próxima rota */ }
    }
    return [];
  }
}

function textOf(parts) {
  return parts.filter((p) => p.type === 'text' && p.text).map((p) => p.text).join('\n').trim();
}

module.exports = { OpenCode, candidates, dirs, request, findCli, probe, authHeaders, serverKey, sessionUrl };
