'use strict';
// Testes do cérebro OpenCode local (ponte -> OpenCode -> servidor falso v2), sem Electron.
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { OpenCode } = require('../src/main/opencode');
const { criarCerebroOpenCode } = require('../src/main/cerebro-opencode');
const { createStore } = require('../src/main/settings');
const { CEREBROS, resolverCerebro } = require('../src/main/cerebros');

async function main() {
  // Lista de cérebros: OpenCode entra como 7º cérebro local; id inválido cai no padrão Claude.
  const local = CEREBROS.find((c) => c.id === 'opencode');
  assert(local && local.tipo === 'opencode' && local.local === true && !local.particao, 'OpenCode na lista como cérebro local');
  assert.strictEqual(resolverCerebro('opencode'), 'opencode');
  assert.strictEqual(resolverCerebro('nao-existe'), 'claude');
  console.log('ok  cérebro OpenCode na lista e seleção');

  const seen = { createBodies: [], prompts: [], replies: [], aborts: [], diffs: 0 };
  const state = { messages: [], pendentes: new Map(), seq: 0, msgSeq: 0, hang: false };

  const server = http.createServer((req, res) => {
    const auth = 'Basic ' + Buffer.from('opencode:segredo').toString('base64');
    if (req.headers.authorization !== auth) { res.writeHead(401); return res.end('{}'); }
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const send = (value, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(value === undefined ? '' : JSON.stringify(value)); };
      const json = body ? JSON.parse(body) : null;
      const pathname = new URL(req.url, 'http://x').pathname;

      if (pathname === '/api/info' && req.method === 'GET') return send({ version: '2.0.0' });
      if (pathname === '/api/session/active' && req.method === 'GET') return send({ data: [] });
      if (pathname === '/api/session' && req.method === 'POST') {
        seen.createBodies.push(json);
        return send({ data: { id: 'ses_nova' } });
      }

      const m = pathname.match(/^\/api\/session\/([^/]+)(?:\/(message|permission|permission\/[^/]+\/reply|prompt|interrupt|diff))?$/);
      if (!m) return send({ error: 'nao existe' }, 404);
      const sessionId = decodeURIComponent(m[1]);
      const action = m[2] || '';

      if (action === 'message' && req.method === 'GET') {
        if (sessionId === 'ses_velha') return send({ error: 'sessao expirada' }, 404);
        return send({ data: state.messages });
      }
      if (action === 'prompt' && req.method === 'POST') {
        seen.prompts.push({ sessionId, text: json.text });
        if (state.hang) return send({ data: { id: 'turn' + (++state.seq) } });
        const permId = 'perm' + (++state.seq);
        state.pendentes.set(permId, { sessionId, text: json.text });
        return send({ data: { id: 'turn' + state.seq } });
      }
      if (action === 'permission' && req.method === 'GET') {
        const list = [];
        for (const [id, entry] of state.pendentes) {
          if (entry.sessionId === sessionId) list.push({ id, sessionID: sessionId, action: 'bash', resources: [entry.text] });
        }
        return send({ data: list });
      }
      if (/^permission\/[^/]+\/reply$/.test(action) && req.method === 'POST') {
        const permId = decodeURIComponent(action.split('/')[1]);
        seen.replies.push({ sessionId, permId, body: json });
        const entry = state.pendentes.get(permId);
        state.pendentes.delete(permId);
        if (entry) {
          setTimeout(() => {
            state.messages.unshift({
              id: 'msg_' + (++state.msgSeq), type: 'assistant', finish: 'stop',
              content: [{ type: 'text', text: 'Resposta: ' + entry.text }]
            });
          }, 15);
        }
        return send({});
      }
      if (action === 'interrupt' && req.method === 'POST') {
        seen.aborts.push(sessionId);
        return send({});
      }
      if (action === 'diff' && req.method === 'GET') {
        seen.diffs++;
        return send([{ file: 'nota.txt', additions: 2, deletions: 1, status: 'modified' }]);
      }
      return send({ error: 'nao existe' }, 404);
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-opencode-'));

  try {
    const store = createStore(path.join(tmp, 'settings.json'));
    const projeto = path.join(tmp, 'projeto');
    store.set({ workdir: projeto, sessionId: 'ses_velha' });
    const opencode = new OpenCode(() => ({ url, password: 'segredo' }));
    const perguntas = [];
    const cerebro = criarCerebroOpenCode({
      opencode, store, log: () => {},
      askPermission: async (req) => { perguntas.push(req); return 'reject'; }
    });
    const opts = { pollMs: 15, timeoutMs: 4000 };

    // 1) Sessão expirada (404) cria outra na pasta configurada; permissão é perguntada e negada; diff é lido.
    const info1 = {};
    const r1 = await cerebro.pedir('primeira tarefa', new AbortController().signal, info1, opts);
    assert.strictEqual(r1, 'Resposta: primeira tarefa');
    assert.strictEqual(info1.sessao, 'ses_nova');
    assert.deepStrictEqual(info1.arquivos, [{ file: 'nota.txt', additions: 2, deletions: 1, status: 'modified' }]);
    assert.strictEqual(store.get('sessionId'), 'ses_nova');
    assert.strictEqual(seen.createBodies.length, 1);
    assert.deepStrictEqual(seen.createBodies[0], { title: 'Jarvis', location: { directory: projeto } });
    assert.strictEqual(perguntas.length, 1);
    assert.strictEqual(perguntas[0].id, 'perm1');
    assert.deepStrictEqual(seen.replies[0], { sessionId: 'ses_nova', permId: 'perm1', body: { decision: 'reject' } });
    assert.strictEqual(seen.diffs, 1);
    console.log('ok  OpenCode: sessão nova, prompt, permissão e diff');

    // 2) A sessão "Jarvis" é reaproveitada no pedido seguinte (não cria outra).
    const info2 = {};
    const r2 = await cerebro.pedir('segunda tarefa', new AbortController().signal, info2, opts);
    assert.strictEqual(r2, 'Resposta: segunda tarefa');
    assert.strictEqual(info2.sessao, 'ses_nova');
    assert.strictEqual(seen.createBodies.length, 1);
    assert.strictEqual(seen.prompts.length, 2);
    assert.deepStrictEqual(seen.prompts[1], { sessionId: 'ses_nova', text: 'segunda tarefa' });
    console.log('ok  OpenCode: sessão reaproveitada');

    // 3) Cancelar (AbortController) interrompe o turno no OpenCode de verdade.
    state.hang = true;
    const controller = new AbortController();
    const cancelando = cerebro.pedir('demorada', controller.signal, {}, opts);
    setTimeout(() => controller.abort(), 40);
    await assert.rejects(cancelando, /Tarefa cancelada/);
    assert.deepStrictEqual(seen.aborts, ['ses_nova']);
    state.hang = false;
    console.log('ok  OpenCode: cancelamento interrompe o turno');

    // 4) "Nova sessão" manual (menu) cria outra e passa a ser a salva.
    store.set({ sessionId: 'ses_velha' });
    const nova = await cerebro.novaSessao();
    assert.strictEqual(nova, 'ses_nova');
    assert.strictEqual(store.get('sessionId'), 'ses_nova');
    assert.strictEqual(seen.createBodies.length, 2);
    console.log('ok  OpenCode: nova sessão manual');
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('\nTodos os testes do cérebro OpenCode passaram.');
}

main().then(() => process.exit(0), (err) => { console.error(err); process.exit(1); });
