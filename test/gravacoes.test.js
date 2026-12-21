'use strict';
const assert = require('assert');
const { criarGravacoes, escolherPasta, candidatas, PASTA_PADRAO, SCRIPT_ATALHO } = require('../src/main/gravacoes');

const testes = [];
const teste = (nome, fn) => testes.push([nome, fn]);

teste('usa a pasta pedida quando ela existe', () => {
  const lista = candidatas('D:\\Videos');
  assert.strictEqual(escolherPasta(lista, () => true), PASTA_PADRAO);
});

teste('cai para a pasta Vídeos do Windows quando a padrão não existe', () => {
  const lista = candidatas('D:\\Videos');
  const alvo = 'D:\\Videos\\Gravações de Tela';
  assert.strictEqual(escolherPasta(lista, (p) => p === alvo), alvo);
});

teste('sem nenhuma pasta existente, devolve a pedida (para ser criada)', () => {
  assert.strictEqual(escolherPasta(candidatas('D:\\Videos'), () => false), PASTA_PADRAO);
});

teste('abrirPasta cria a pasta se faltar e abre no Explorer', async () => {
  const feitos = { criou: null, abriu: null };
  const g = criarGravacoes({
    shell: { openPath: async (p) => { feitos.abriu = p; return ''; } },
    pastaVideos: () => '',
    log: () => {}, notify: () => { throw new Error('não devia avisar erro'); },
    fsx: { existsSync: () => false, mkdirSync: (p) => { feitos.criou = p; } }
  });
  const r = await g.abrirPasta();
  assert.strictEqual(r.ok, true);
  assert.strictEqual(feitos.criou, PASTA_PADRAO);
  assert.strictEqual(feitos.abriu, PASTA_PADRAO);
});

teste('erro do Explorer vira aviso, sem derrubar o app', async () => {
  let aviso = '';
  const g = criarGravacoes({
    shell: { openPath: async () => 'acesso negado' },
    pastaVideos: () => { throw new Error('sem pasta videos'); },
    log: () => {}, notify: (t, m) => { aviso = m; },
    fsx: { existsSync: () => true, mkdirSync: () => {} }
  });
  const r = await g.abrirPasta();
  assert.strictEqual(r.ok, false);
  assert.ok(aviso.includes('acesso negado'));
});

teste('ícone dispara o atalho Win+Shift+R pelo script do PowerShell', () => {
  const { EventEmitter } = require('events');
  let chamada = null;
  const g = criarGravacoes({
    shell: {}, pastaVideos: () => '', log: () => {}, notify: () => { throw new Error('não devia avisar erro'); },
    plataforma: 'win32',
    spawnFn: (cmd, args, opt) => { chamada = { cmd, args, opt }; const p = new EventEmitter(); p.unref = () => {}; return p; }
  });
  const r = g.iniciarGravacao();
  assert.strictEqual(r.ok, true);
  assert.strictEqual(chamada.cmd, 'powershell.exe');
  assert.ok(chamada.args.includes(SCRIPT_ATALHO));
  assert.ok(require('fs').existsSync(SCRIPT_ATALHO), 'o script do atalho precisa existir');
  assert.strictEqual(chamada.opt.windowsHide, true);
});

teste('falha ao iniciar o PowerShell vira aviso', () => {
  const { EventEmitter } = require('events');
  let aviso = '';
  const p = new EventEmitter(); p.unref = () => {};
  const g = criarGravacoes({
    shell: {}, pastaVideos: () => '', log: () => {}, notify: (t, m) => { aviso = m; },
    plataforma: 'win32', spawnFn: () => p
  });
  assert.strictEqual(g.iniciarGravacao().ok, true);
  p.emit('error', new Error('powershell sumiu'));
  assert.ok(aviso.includes('powershell sumiu'));
});

teste('fora do Windows o atalho avisa e não executa nada', () => {
  let aviso = ''; let rodou = false;
  const g = criarGravacoes({
    shell: {}, pastaVideos: () => '', log: () => {}, notify: (t, m) => { aviso = m; },
    plataforma: 'linux', spawnFn: () => { rodou = true; }
  });
  assert.strictEqual(g.iniciarGravacao().ok, false);
  assert.strictEqual(rodou, false);
  assert.ok(aviso.includes('Windows'));
});

(async () => {
  let falhas = 0;
  for (const [nome, fn] of testes) {
    try { await fn(); console.log('ok  ' + nome); } catch (e) { falhas++; console.log('ERRO ' + nome + ': ' + e.message); }
  }
  if (falhas) { console.log(`\n${falhas} teste(s) falharam.`); process.exit(1); }
  console.log('\nTodos os testes passaram.');
})();
