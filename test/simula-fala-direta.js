// Teste de simulaÃ§Ã£o (nÃ£o faz parte do app): roda o navegador.js de verdade com pÃ¡ginas de mentira
// e mostra QUANDO cada frase sai para a voz e quando o resultado final Ã© entregue.
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const FONTE = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer', 'navegador.js'), 'utf8');
const PROMPT = 'Apague o arquivo teste.txt da Ã¡rea de trabalho.';
const RESPOSTA = 'Pronto! O arquivo teste.txt foi apagado da Ãrea de Trabalho. Quer que eu faÃ§a mais alguma coisa?';
const CENARIO = process.argv[2] || 'marcador'; // marcador | sem-marcador

let tEnvio = 0;
const T = () => ((Date.now() - tEnvio) / 1000).toFixed(2) + 's';

// ---------- "pÃ¡gina" do ChatGPT ----------
function criarPagina() {
  const ctx = vm.createContext({ console, setTimeout, clearTimeout, Date, Promise, JSON, Object, Array, Set, String, Math });
  const g = vm.runInContext('this', ctx);
  g.window = g;
  const corpo = () => {
    const t = (Date.now() - tEnvio) / 1000;
    let s = 'Pular para o conteÃºdo\nChatGPT\nNovo chat\nBiblioteca\nRecentes\nCriar pasta\n';
    if (t < 0) return s;
    s += 'VocÃª disse:\n' + PROMPT + '\n';
    if (t >= 0.5) s += 'Pensando\n';
    if (t >= 2) s += 'Criandoâ€¦\nTrabalhando\n';
    if (t >= 3) {
      s = s.replace('Pensando\n', '').replace('Criandoâ€¦\nTrabalhando\n', '');
      s += 'Pensou por 3s\n';
      if (CENARIO === 'marcador') s += 'ChatGPT disse:\n\n';
      const ini = 3;
      const n = Math.min(RESPOSTA.length, Math.floor(((t - ini) / 2.5) * RESPOSTA.length));
      s += RESPOSTA.slice(0, Math.max(0, n));
      if (n >= RESPOSTA.length) s += '\n\nResposta mais recente\n\n\n\nPensar';
    }
    return s;
  };
  const gerando = () => (Date.now() - tEnvio) / 1000 < 5.6;
  g.document = {
    get body() { return { get innerText() { return corpo(); } }; },
    querySelectorAll: () => [],
    querySelector: (sel) => (/stop-button|Stop|Parar|Interromper/.test(sel) && gerando() ? {} : null)
  };
  return ctx;
}
const pagina = criarPagina();

// ---------- "app" (lado do navegador.js) ----------
const handlers = {};
const dom = {};
const elemento = () => ({
  classList: { toggle() {}, add() {}, remove() {} }, dataset: {}, style: {}, hidden: false, value: '', textContent: '',
  addEventListener() {}, setAttribute() {}, remove() {}, appendChild() {}, focus() {}, getBoundingClientRect: () => ({ width: 0 }), offsetWidth: 0
});
const view = (nome) => ({
  ...elemento(), nome,
  addEventListener(ev, fn) { (dom[nome + ':' + ev] = dom[nome + ':' + ev] || []).push(fn); },
  getURL: () => 'https://chatgpt.com/', loadURL() {}, canGoBack: () => false, canGoForward: () => false,
  executeJavaScript: async (code) => {
    if (code.includes('insertText')) { tEnvio = Date.now(); return true; } // "enviar o pedido"
    if (code.startsWith('!!document.querySelector')) return true;
    return vm.runInContext(code, pagina);
  }
});
const palcoStub = {
  ...elemento(),
  appendChild(el) {
    setTimeout(() => { for (const fn of dom[el.nome + ':dom-ready'] || []) fn(); }, 15);
  }
};
const painelStub = { ...elemento(), classList: { add: (...c) => console.log('[' + T() + '] painel +' + c.join(','), '| aberto/oculto'), remove: (...c) => console.log('[' + T() + '] painel -' + c.join(',')), toggle() {} } };
Object.defineProperty(painelStub, 'hidden', { get() { return this._h; }, set(v) { this._h = v; console.log('[' + T() + '] painel hidden =', v); } });
const els = { navegador: painelStub, 'navegador-palco': palcoStub };
let concluiu;
const fim = new Promise((r) => { concluiu = r; });

const api = {
  config: () => Promise.resolve({ cerebro: 'chatgpt' }),
  on: (n, fn) => { handlers[n] = fn; },
  setInteractive() {}, navegadorEstado() {},
  cerebroTrecho: (p) => console.log(`[${T()}] voz recebe:`, JSON.stringify(p.texto)),
  cerebroResultado: (p) => { console.log(`[${T()}] RESULTADO FINAL entregue ao Gemini:`, JSON.stringify(p.error || p.text)); console.log('diag:', p.diag); concluiu(); }
};
const win = { jarvis: api, addEventListener() {}, dispatchEvent() {} };
const doc = {
  getElementById: (id) => els[id] || elemento(),
  createElement: (tag) => view(tag),
  body: { dataset: {} }, documentElement: { addEventListener() {} }, addEventListener() {}
};
const ctxApp = vm.createContext({ window: win, document: doc, console, setTimeout, clearTimeout, setInterval, clearInterval, Promise, Date, Event: function () {}, URL, WeakSet, Object, JSON, Math, String, Error });
vm.runInContext(FONTE, ctxApp);
setTimeout(() => handlers['cerebro-pedido']({ id: 't1', prompt: PROMPT, cerebro: 'chatgpt' }), 100);
fim.then(() => setTimeout(() => process.exit(0), 11500));
setTimeout(() => { console.log('TIMEOUT do teste'); process.exit(1); }, 40000);

