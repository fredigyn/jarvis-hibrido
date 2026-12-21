'use strict';
// Roda o navegador.js real com DOM e webview falsos: abrir, fechar no meio e outro cérebro ocupado.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { CEREBROS } = require('../src/main/cerebros');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const eventos = {};
const enviados = { resultados: [], estados: [] };
const views = [];

function elemento(tag) {
  const classes = new Set();
  const el = {
    tag, dataset: {}, style: {}, attrs: {}, hidden: true, ouvintes: {},
    classList: { add: (...c) => c.forEach((x) => classes.add(x)), remove: (...c) => c.forEach((x) => classes.delete(x)) },
    addEventListener(n, f) { this.ouvintes[n] = f; },
    setAttribute(n, v) { this.attrs[n] = v; },
    focus() {},
    contentWindow: { postMessage() {} }
  };
  if (tag === 'webview') Object.assign(el, {
    removida: false, recargas: 0,
    getURL() { return this.attrs.src; },
    loadURL(u) { this.attrs.src = u; },
    reload() { this.recargas++; },
    remove() { this.removida = true; },
    // A página "pensa" para sempre na leitura da resposta; o resto responde na hora.
    executeJavaScript(codigo) {
      if (codigo.startsWith('!!document')) return Promise.resolve(true);
      if (/const texto = "/.test(codigo)) return Promise.resolve(true);
      if (codigo.includes('__jarvisCancelar = ') || codigo.includes('__jarvisFila || []')) return Promise.resolve([]);
      return new Promise(() => {});
    }
  });
  return el;
}

const nos = {};
const corpo = elemento('body');
const janela = { jarvis: null, addEventListener() {}, dispatchEvent() {} };
janela.jarvis = {
  on: (n, f) => { eventos[n] = f; },
  config: async () => ({ cerebros: CEREBROS, cerebro: 'claude' }),
  navegadorEstado: (a) => enviados.estados.push(a),
  setInteractive() {}, escolherCerebro() {}, abrirResultado: async () => false, cerebroTrecho() {},
  cerebroResultado: (r) => enviados.resultados.push(r)
};
const document = {
  body: corpo,
  getElementById: (id) => (nos[id] ||= elemento(id)),
  addEventListener() {},
  createElement: (tag) => { const e = elemento(tag); views.push(e); setTimeout(() => e.ouvintes['dom-ready']?.(), 0); return e; }
};
nos['navegador-palco'] = Object.assign(elemento('palco'), { appendChild() {} });

vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/renderer/navegador.js'), 'utf8'), {
  window: janela, document, setTimeout, clearTimeout, setInterval, clearInterval, Event: class {}, URL, console
});

const aberto = () => corpo.dataset.painel === 'aberto';

(async () => {
  await sleep(10);

  // Cartão do HUD: Claude já inicia pré-carregado; trocar para o Gemini desmonta o anterior e abre sem recarregar.
  assert.strictEqual(views.length, 1);
  assert.strictEqual(views[0].attrs.partition, 'persist:jarvis-claude');
  eventos['cerebro']('gemini');
  eventos['painel-abrir']();
  eventos['painel-abrir']();
  assert(aberto(), 'painel deveria abrir na hora');
  const ativas = views.filter((v) => !v.removida);
  assert.strictEqual(ativas.length, 1);
  const gemini = ativas[0];
  assert.strictEqual(gemini.attrs.partition, 'persist:jarvis-gemini');
  assert.strictEqual(gemini.recargas, 0);
  console.log('ok  abre o Gemini na hora, sem recarregar');

  // Fechar no meio da criação: desmonta a página e a fila não trava.
  eventos['cerebro-pedido']({ id: 'a', prompt: 'crie uma imagem', cerebro: 'gemini' });
  await sleep(50);
  eventos['painel-fechar']();
  eventos['cerebro-cancelar']('a');
  eventos['cerebro']('claude');
  await sleep(400);
  assert(!aberto() && gemini.removida, 'a página do Gemini deveria sair da memória');
  console.log('ok  fechar no meio libera a memória');

  // Com o Claude ocupado, pedir imagem não destrói a página dele.
  eventos['cerebro-pedido']({ id: 'b', prompt: 'liste arquivos', cerebro: 'claude' });
  await sleep(700);
  const claude = views[views.length - 1];
  assert.strictEqual(claude.attrs.partition, 'persist:jarvis-claude', 'a fila não andou');
  eventos['cerebro']('gemini');
  eventos['painel-abrir']();
  eventos['cerebro-pedido']({ id: 'c', prompt: 'crie uma imagem', cerebro: 'gemini' });
  assert(!claude.removida, 'a página do Claude foi destruída com a tarefa rodando');
  eventos['cerebro-cancelar']('b');
  claude.executeJavaScript = async () => { throw new Error('parado'); };
  // O Claude termina (aqui: o usuário o desmonta pelo cancelamento) e o Gemini assume.
  eventos['cerebro-liberar']();
  assert(!claude.removida, 'liberar RAM não pode agir com tarefa rodando');
  console.log('ok  pedido de imagem espera o cérebro ocupado');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
