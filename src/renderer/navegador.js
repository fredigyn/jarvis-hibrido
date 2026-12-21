'use strict';
// Navegador experimental: cartão pequeno -> painel grande, sem prazo automático.
(() => {
  const api = window.jarvis;
  const $ = (id) => document.getElementById(id);
  const painel = $('navegador');
  const avatar = $('avatar');
  const palco = $('navegador-palco');
  const form = $('navegador-form');
  const endereco = $('navegador-endereco');
  const status = $('navegador-status');
  if (!api || !painel || !avatar || !palco) return;
  const HOST_POR_TIPO = {
    claude: /^https:\/\/claude\.ai\//i,
    chatgpt: /^https:\/\/(chatgpt\.com|chat\.openai\.com)\//i,
    gemini: /^https:\/\/gemini\.google\.com\//i
  };
  const SITES = {
    chatgpt: { id: 'chatgpt', tipo: 'chatgpt', nome: 'ChatGPT', tag: 'CÉREBRO · CHATGPT', particao: 'persist:jarvis-browser', inicio: 'https://chatgpt.com/', host: HOST_POR_TIPO.chatgpt },
    claude: { id: 'claude', tipo: 'claude', nome: 'Claude · Conta 1', tag: 'CÉREBRO · CLAUDE · CONTA 1', particao: 'persist:jarvis-claude', inicio: 'https://claude.ai/', host: HOST_POR_TIPO.claude }
  };
  function registrarCerebros(lista) {
    if (!Array.isArray(lista) || !lista.length) return;
    for (const key of Object.keys(SITES)) delete SITES[key];
    for (const c of lista) {
      const tipo = c.tipo === 'chatgpt' ? 'chatgpt' : c.tipo === 'opencode' ? 'opencode' : c.tipo === 'gemini' ? 'gemini' : 'claude';
      const local = tipo === 'opencode' || c.local === true;
      SITES[c.id] = local
        ? { id: c.id, tipo, nome: c.nome || c.id, tag: c.tag || 'CÉREBRO · OPENCODE', local: true }
        : {
          id: c.id,
          tipo,
          nome: c.nome || c.id,
          tag: c.tag || ('CÉREBRO · ' + String(c.nome || c.id).toUpperCase()),
          local: false,
          particao: c.particao || 'persist:jarvis-claude',
          inicio: c.inicio || (tipo === 'chatgpt' ? 'https://chatgpt.com/' : tipo === 'gemini' ? 'https://gemini.google.com/app?hl=pt-BR' : 'https://claude.ai/'),
          host: HOST_POR_TIPO[tipo]
        };
    }
  }
  let cerebro = 'claude';
  let view = null;
  let aberto = false; let interativo = false; let esconder = 0;
  let fila = Promise.resolve();
  // Pedidos cancelados pelo usuário (o main avisa por 'cerebro-cancelar'); idAtual é o pedido que está rodando agora.
  const cancelados = new Set();
  let idAtual = null;
  // Durante a tarefa o painel fica "ligado mas invisível" (a página do ChatGPT/Claude precisa continuar rodando);
  // ele só aparece quando a tarefa termina, fica TEMPO_PAINEL ms na tela e fecha sozinho.
  const TEMPO_PAINEL = 10000;
  let emTarefa = 0; let timerFecha = 0; let timerFechaAnim = 0;
  function deveManterAtivo() {
    if (emTarefa > 0) return true;
    const site = SITES[cerebro];
    return !!(view && site && !site.local && site.tipo !== 'gemini');
  }
  function atualizarModoOculto() {
    if (aberto) return;
    painel.classList.remove('saindo', 'on');
    if (deveManterAtivo()) {
      painel.classList.add('oculto');
      painel.hidden = false;
    } else {
      painel.classList.remove('oculto');
      painel.hidden = true;
    }
  }
  function prepararOculto() {
    clearTimeout(timerFecha); timerFecha = 0;
    clearTimeout(timerFechaAnim); timerFechaAnim = 0;
    if (aberto) fechar();
    clearTimeout(timerFechaAnim); timerFechaAnim = 0;
    painel.hidden = false; painel.classList.remove('saindo', 'on'); painel.classList.add('oculto');
  }
  function esconderOculto() {
    atualizarModoOculto();
  }
  function mostrarResultado() {
    if (aberto) return; // o usuário já abriu o painel por conta própria: não fecha na cara dele
    painel.classList.remove('oculto');
    abrir();
    clearTimeout(timerFecha);
    timerFecha = setTimeout(() => { timerFecha = 0; fechar(); }, TEMPO_PAINEL);
  }
  let ultimoDiag = ''; // como a última resposta foi encontrada na página (vai para o registro do app, para facilitar ajustes)
  // O painel do cérebro vive no HUD (avatar-paineis.js): recebe o cérebro ativo e o estado por mensagem.
  let trabalhando = false;
  let aviso = ''; let timerAviso = 0;
  function atualizarCerebro() {
    const site = SITES[cerebro] || SITES.claude;
    const dica = aviso || (site.local ? 'Clique para ver o último resultado' : site.tipo === 'gemini' ? 'Clique para criar imagem' : 'Clique para abrir o navegador');
    try {
      avatar.contentWindow.postMessage({ __jarvis_cerebro: 1, id: cerebro, tag: site.tag, tipo: site.tipo, local: !!site.local, trabalhando, dica }, '*');
    } catch {}
  }
  const prontos = new WeakSet(); // webviews que já dispararam dom-ready
  let abortarAtual = null; // encerra o pedido em andamento se a página dele for desmontada (senão a fila trava)
  let pendente = ''; // Gemini escolhido enquanto outro cérebro ainda trabalha: troca quando ele terminar
  let cerebroDaTarefa = '';
  function desmontarView() {
    if (!view) return;
    if (abortarAtual) abortarAtual();
    const antiga = view;
    view = null;
    prontos.delete(antiga);
    try { antiga.remove(); } catch {}
  }
  function garantirView() {
    if (view) return view;
    const site = SITES[cerebro] || SITES.claude;
    const v = document.createElement('webview');
    v.setAttribute('partition', site.particao);
    v.setAttribute('allowpopups', '');
    v.setAttribute('src', site.inicio);
    const ativo = () => v === view;
    v.addEventListener('did-navigate', (e) => { if (ativo()) { endereco.value = e.url; status.textContent = e.url; } });
    v.addEventListener('did-navigate-in-page', (e) => { if (ativo()) { endereco.value = e.url; status.textContent = e.url; } });
    v.addEventListener('did-start-loading', () => { if (ativo()) status.textContent = 'Carregando…'; });
    v.addEventListener('did-stop-loading', () => { if (ativo()) status.textContent = endereco.value; });
    v.addEventListener('dom-ready', () => {
      prontos.add(v);
      if (site.tipo === 'chatgpt') v.executeJavaScript(ESCONDER_UPSELL).catch(() => {});
    });
    v.addEventListener('did-fail-load', (e) => { if (ativo() && e.errorCode !== -3) status.textContent = 'Falha ao carregar: ' + e.errorDescription; });
    v.addEventListener('new-window', (e) => { e.preventDefault(); if (ativo()) navegar(e.url); });
    palco.appendChild(v);
    view = v;
    return v;
  }
  function escolherCerebro(nome, preCarregar = true) {
    const proximo = SITES[nome] ? nome : 'claude';
    if (proximo !== cerebro) desmontarView();
    cerebro = proximo;
    clearTimeout(timerAviso); timerAviso = 0; aviso = '';
    const site = SITES[cerebro];
    if (site.local) {
      // OpenCode roda direto no PC: não tem página web nem webview para carregar.
      endereco.value = '';
      status.textContent = 'Cérebro: ' + site.nome + ' (roda local, sem página web)';
      atualizarCerebro();
      if (aberto) fechar();
      else atualizarModoOculto();
      return;
    }
    let urlAtual = site.inicio;
    if (view && prontos.has(view)) { try { urlAtual = view.getURL() || site.inicio; } catch {} }
    endereco.value = urlAtual;
    status.textContent = 'Cérebro: ' + site.nome;
    atualizarCerebro();
    if (aberto) {
      garantirView();
    } else if (preCarregar && site.tipo !== 'gemini') {
      // Mantém só a conta selecionada sempre carregada e viva (invisível, sem display:none), economizando as outras.
      clearTimeout(timerFechaAnim); timerFechaAnim = 0;
      painel.classList.remove('saindo', 'on');
      painel.classList.add('oculto');
      painel.hidden = false;
      garantirView();
    } else {
      atualizarModoOculto();
    }
  }
  escolherCerebro('claude', false);
  api.config().then((c) => {
    if (c && c.cerebros) registrarCerebros(c.cerebros);
    escolherCerebro((c && c.cerebro) || cerebro, true);
    if (c && c.working) { trabalhando = true; atualizarCerebro(); }
  }).catch(() => escolherCerebro(cerebro, true));
  api.on('cerebro', (nome) => {
    // Só existe um <webview>: trocar agora destruiria a página que ainda está respondendo.
    if (nome === 'gemini' && emTarefa && cerebroDaTarefa !== 'gemini') { pendente = nome; return; }
    pendente = '';
    escolherCerebro(nome);
  });
  // Menu da bandeja ou pedido de imagem: o main já trocou o cérebro para o Gemini; aqui só abre o painel e carrega a página.
  function abrirGemini() {
    clearTimeout(timerFecha); timerFecha = 0;
    abrir();
    garantirView(); // nunca recarrega: recarregar perderia uma imagem em criação
  }
  api.on('painel-abrir', () => {
    if (pendente) { avisarCerebro('O Gemini abre quando a tarefa atual terminar.'); return; }
    const site = SITES[cerebro] || SITES.claude;
    if (!site.local) abrirGemini();
  });
  api.on('cerebro-liberar', () => {
    if (SITES[cerebro] && SITES[cerebro].local) {
      status.textContent = 'O OpenCode roda local: não usa memória de navegador.';
      return;
    }
    if (emTarefa > 0) { status.textContent = 'Aguarde a tarefa terminar para liberar a memória.'; return; }
    desmontarView();
    if (aberto) fechar();
    atualizarModoOculto();
    status.textContent = 'Memória liberada (0 MB).';
  });
  api.on('working', (on) => { trabalhando = !!on; atualizarCerebro(); });

  function setInterativo(on) { if (on === interativo) return; interativo = on; api.setInteractive(on); }
  function normalizar(valor) {
    let texto = String(valor || '').trim();
    if (!texto) return 'https://www.google.com';
    if (!/^https?:\/\//i.test(texto)) {
      if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(texto)) texto = 'https://' + texto;
      else texto = 'https://www.google.com/search?q=' + encodeURIComponent(texto);
    }
    try { const u = new URL(texto); return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : 'https://www.google.com'; }
    catch { return 'https://www.google.com/search?q=' + encodeURIComponent(texto); }
  }
  function navegar(valor) { const v = garantirView(); const url = normalizar(valor); endereco.value = url; status.textContent = 'Navegando para ' + url; v.loadURL(url); }
  function ehSiteAtual(v = view) { if (!v || !prontos.has(v)) return false; try { return SITES[cerebro].host.test(v.getURL()); } catch { return false; } }
  function esperar(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
  // Páginas de login: se o cérebro caiu numa delas, não adianta esperar a caixa de mensagem aparecer.
  const URL_LOGIN = /^https:\/\/claude\.ai\/(login|logout|onboarding)|auth\.openai\.com|chatgpt\.com\/auth\/|accounts\.google\.com|\/(login|log-in|sign-?in)(\/|\?|$)/i;
  async function esperarPagina(v, id) {
    let naLogin = 0;
    for (let i = 0; i < 60; i++) {
      if (id && cancelados.has(id)) throw new Error('Tarefa cancelada.');
      if (prontos.has(v)) {
        let url = '';
        try { url = v.getURL(); } catch {}
        naLogin = URL_LOGIN.test(url) ? naLogin + 1 : 0;
        if (naLogin >= 4) throw new Error('O ' + SITES[cerebro].nome + ' está sem login. Abra o painel do cérebro, entre na conta e peça de novo.');
        try {
          const pronto = await v.executeJavaScript(`!!document.querySelector('textarea, [contenteditable="true"]') && (!document.readyState || document.readyState === 'complete')`, true);
          if (pronto) return;
        } catch {}
      }
      await esperar(500);
    }
    throw new Error('Não encontrei a caixa de mensagem. Abra o painel, faça login no ' + SITES[cerebro].nome + ' e tente novamente.');
  }
  // Página pode recarregar ou redirecionar no meio do envio/leitura ("WebFrame was removed before script could run").
  const FRAME_MORTO = /WebFrame was removed|frame was destroyed|Object has been destroyed|execution context was destroyed|Script failed to execute/i;
  // Nesse caso espera a página assentar e tenta de novo (até 3 vezes), sem mandar o mesmo pedido duas vezes.
  async function executarEnvio(v, id, fragmento, codigo) {
    for (let tentativa = 0; ; tentativa++) {
      try { return await v.executeJavaScript(codigo, true); }
      catch (e) {
        if (tentativa >= 3 || !FRAME_MORTO.test(String((e && e.message) || e))) throw e;
        if (id && cancelados.has(id)) throw new Error('Tarefa cancelada.');
        status.textContent = 'A página recarregou, tentando enviar de novo…';
        await esperar(1500);
        await esperarPagina(v, id);
        await esperar(800);
        try {
          // Se o pedido já aparece na conversa (fora da caixa de digitação), o envio tinha dado certo.
          const jaEnviado = await v.executeJavaScript('(() => { const f = ' + JSON.stringify(fragmento) + '; if (!f) return false; const corpo = document.body.innerText || ""; const ed = document.querySelector("[contenteditable=true], textarea"); const naCaixa = ed && String(ed.value || ed.innerText || "").includes(f) ? 1 : 0; return corpo.split(f).length - 1 > naCaixa; })()', true);
          if (jaEnviado) return 'ok';
        } catch {}
      }
    }
  }
  // Gemini (Nano Banana): o painel fica visível o tempo todo para acompanhar a criação da imagem;
  // o pedido é digitado na página do Gemini e a resposta final (texto/imagem) é lida quando a página para de gerar.
  async function enviarParaGemini(prompt, id) {
    abrirGemini();
    const v = view;
    if (prontos.has(v) && !ehSiteAtual(v)) {
      status.textContent = 'Abrindo o Gemini…';
      prontos.delete(v);
      v.loadURL(SITES.gemini.inicio);
    }
    await esperarPagina(v, id);
    try { await v.executeJavaScript('window.__jarvisCancelar = false', true); } catch {}
    status.textContent = 'Enviando o pedido ao Gemini…';
    const enviado = await v.executeJavaScript(`(async () => {
      const texto = ${JSON.stringify(String(prompt).slice(0, 12000))};
      if (document.querySelector('a[href*="accounts.google.com/ServiceLogin"]')) return 'sem-login';
      const el = document.querySelector('rich-textarea [contenteditable="true"], [contenteditable="true"]') || document.querySelector('textarea');
      if (!el) return false;
      window.__jarvisAntes = document.querySelectorAll('model-response').length;
      el.focus();
      if (el.matches('textarea')) {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
        if (setter) setter.call(el, texto); else el.value = texto;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: texto, composed: true }));
      } else {
        const sel = window.getSelection(); const faixa = document.createRange();
        faixa.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(faixa);
        let ok = false; try { ok = document.execCommand('insertText', false, texto); } catch {}
        if (!ok) { el.textContent = texto; el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: texto, composed: true })); }
      }
      await new Promise((r) => setTimeout(r, 500));
      const botoes = Array.from(document.querySelectorAll('button'));
      const botao = document.querySelector('button[aria-label*="Enviar" i], button[aria-label*="Send" i], button.send-button')
        || botoes.find((b) => !b.disabled && /enviar|send/i.test(b.getAttribute('aria-label') || '') && !b.closest('header, nav, [role="navigation"]'));
      if (botao && !botao.disabled) { botao.click(); return true; }
      el.focus();
      for (const tipo of ['keydown', 'keypress', 'keyup']) el.dispatchEvent(new KeyboardEvent(tipo, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true }));
      return true;
    })()`, true);
    if (enviado === 'sem-login') throw new Error('O Gemini está sem login. Entre com sua conta Google no painel e peça de novo.');
    if (!enviado) throw new Error('Não encontrei a caixa de mensagem do Gemini.');
    if (id && cancelados.has(id)) throw new Error('Tarefa cancelada.');
    status.textContent = 'O Gemini está criando…';
    const r = await v.executeJavaScript(`(async () => {
      const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
      const parando = () => !!document.querySelector('button[aria-label*="Parar" i], button[aria-label*="Stop" i], button[aria-label*="Interromper" i], button[aria-label*="Interrompendo" i]');
      const antes = window.__jarvisAntes || 0;
      let viu = false, calmo = 0, ultimo = '';
      const inicio = Date.now();
      while (Date.now() - inicio < 240000) {
        if (window.__jarvisCancelar) {
          try { const b = document.querySelector('button[aria-label*="Parar" i], button[aria-label*="Stop" i]'); if (b) b.click(); } catch (e) {}
          throw new Error('Tarefa cancelada.');
        }
        // model-response envolve o texto e a imagem; só vale a resposta nova (imagem antiga não conta).
        const lista = document.querySelectorAll('model-response');
        const atual = lista.length > antes ? lista[lista.length - 1] : null;
        const texto = atual ? ((atual.querySelector('message-content') || atual).innerText || '').trim() : '';
        const temImagem = !!atual && Array.from(atual.querySelectorAll('img')).some((i) => i.complete && i.naturalWidth > 200);
        if (texto || temImagem) viu = true;
        const marca = texto + '|' + temImagem;
        if (marca !== ultimo || parando()) { ultimo = marca; calmo = 0; } else if (viu) calmo++;
        if (viu && calmo >= (temImagem ? 6 : 15)) return { texto: texto || 'Imagem criada.', imagem: temImagem };
        await esperar(400);
      }
      throw new Error('O Gemini não terminou a resposta a tempo.');
    })()`, true);
    status.textContent = r.imagem ? 'Imagem pronta.' : 'Resposta do Gemini pronta.';
    return r.texto;
  }
  async function enviarParaCerebro(prompt, id) {
    const site = SITES[cerebro];
    if (site.local) throw new Error('O OpenCode roda local, sem página web.');
    if (site.tipo === 'gemini') return enviarParaGemini(prompt, id);
    const modo = site.tipo;
    prompt = String(prompt).slice(0, 11000);
    prepararOculto();
    const v = garantirView();
    if (prontos.has(v) && !ehSiteAtual(v)) {
      status.textContent = 'Abrindo o ' + site.nome + '…';
      prontos.delete(v);
      v.loadURL(site.inicio);
    }
    await esperarPagina(v, id);
    // Zera o aviso de cancelamento da página (se cancelarem depois disso, o aviso fica de pé até a espera ler).
    try { await v.executeJavaScript('window.__jarvisCancelar = false', true); } catch {}
    // Guarda as mensagens já presentes antes do envio para não confundir caso o site troque de frame/URL ao enviar.
    let antesEnvio = [];
    try {
      const selAntes = modo === 'claude'
        ? '.font-claude-message, [data-testid="assistant-message"], [data-is-streaming]'
        : modo === 'chatgpt'
          ? '[data-markdown-text-style="assistant-message"], [data-chatgpt-copy-reference="1"]'
          : '[data-message-author-role="assistant"], div.markdown, .markdown, [data-testid^="conversation-turn"] article, article';
      antesEnvio = await v.executeJavaScript(`Array.from(document.querySelectorAll(${JSON.stringify(selAntes)})).map((e) => (e.innerText || e.textContent || '').trim()).filter(Boolean)`, true) || [];
    } catch {}
    status.textContent = 'Enviando tarefa ao ' + site.nome + '…';
    const fragEnvio = String(prompt).trim().split('\n').pop().slice(-50);
    const enviado = await executarEnvio(v, id, fragEnvio, `(async () => {
      const texto = ${JSON.stringify(String(prompt).slice(0, 12000))};
      const modo = ${JSON.stringify(modo)};
      const el = document.querySelector(modo === 'claude' ? 'div[contenteditable="true"].ProseMirror, [contenteditable="true"]' : 'textarea, [contenteditable="true"]')
        || document.querySelector('textarea');
      if (!el) return false;
      el.focus();
      if (el.matches('textarea')) {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
        if (setter) setter.call(el, texto); else el.value = texto;
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: texto, composed: true }));
      } else {
        // Editores ProseMirror (Claude) só reconhecem texto inserido como digitação de verdade.
        const sel = window.getSelection();
        const faixa = document.createRange();
        faixa.selectNodeContents(el);
        sel.removeAllRanges();
        sel.addRange(faixa);
        let ok = false;
        try { ok = document.execCommand('insertText', false, texto); } catch {}
        if (!ok) {
          el.textContent = texto;
          el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: texto, composed: true }));
        }
      }
      // Envia e CONFERE: só está enviado quando a caixa esvazia.
      window.__jarvisCaixa = el;
      const saiu = () => !el.isConnected || String((el.matches('textarea') ? el.value : el.innerText) || '').trim().length < 20;
      // O botão de enviar mais próximo da caixa (há outros botões "Enviar" na página).
      const acharBotao = () => {
        for (let no = el.parentElement; no; no = no.parentElement) {
          const b = Array.from(no.querySelectorAll('button')).find((x) => x.getAttribute('data-testid') === 'send-button' || /send|enviar/i.test(x.getAttribute('aria-label') || ''));
          if (b) return b;
        }
        return null;
      };
      const inicio = Date.now();
      let ultimoClique = 0;
      await new Promise((resolve) => setTimeout(resolve, 450));
      while (Date.now() - inicio < 8000) {
        if (saiu()) return 'ok';
        const b = acharBotao();
        if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && Date.now() - ultimoClique > 2000) { ultimoClique = Date.now(); b.click(); }
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      const b = acharBotao();
      return b ? (b.getAttribute('aria-label') || 'sem nome') + (b.disabled ? ', desativado' : ', clicado sem efeito') : 'não encontrado';
    })()`);
    if (!enviado) throw new Error('Não encontrei a caixa de mensagem do ' + site.nome + '.');
    if (id && cancelados.has(id)) throw new Error('Tarefa cancelada.');
    if (enviado !== 'ok') {
      // Último recurso: um Enter "de verdade", como se fosse o teclado.
      v.focus();
      try { await v.executeJavaScript('window.__jarvisCaixa && window.__jarvisCaixa.focus()', true); } catch {}
      v.sendInputEvent({ type: 'keyDown', keyCode: 'Return' });
      v.sendInputEvent({ type: 'char', keyCode: '\r' });
      v.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
      await esperar(1500);
      let parado = false;
      try {
        parado = await v.executeJavaScript('(() => { const c = window.__jarvisCaixa; return !!c && c.isConnected && String(c.value || c.innerText || "").trim().length >= 20; })()', true);
      } catch (e) {
        if (!FRAME_MORTO.test(String((e && e.message) || e))) throw e;
      }
      if (parado) throw new Error('O pedido ficou na caixa do ' + site.nome + ' e não foi enviado (botão de enviar: ' + enviado + ').');
    }
    status.textContent = 'Aguardando resposta do ' + site.nome + '…';
    // Fim do pedido, usado para achar onde a resposta começa se os seletores da página falharem.
    const trecho = String(prompt).slice(0, 12000).trim().split('\n').pop().slice(-50);

    // Fala em tempo real: a página vai colocando as frases prontas em window.__jarvisFila,
    // e aqui a gente busca essa fila a cada 150 ms e manda para o app, que fala na hora.
    let ocupado = false;
    const esvaziarFala = async () => {
      if (ocupado || (id && cancelados.has(id))) return;
      ocupado = true;
      try {
        const pedacos = await v.executeJavaScript('(window.__jarvisFila || []).splice(0)', true);
        if (id) for (const t of pedacos || []) if (t) api.cerebroTrecho({ id, texto: String(t) });
      } catch {} finally { ocupado = false; }
    };
    const relogio = setInterval(() => { if (v !== view) clearInterval(relogio); else esvaziarFala(); }, 150);
    if (modo === 'chatgpt') {
      // DIAGNÓSTICO TEMPORÁRIO (remover depois do conserto): a cada 4 s anota no log como a página do ChatGPT está por dentro.
      const t0 = Date.now(); let n = 0;
      const diagTimer = setInterval(async () => {
        if (v !== view || ++n > 25) { clearInterval(diagTimer); return; }
        try {
          const s = await v.executeJavaScript(DIAG_CHATGPT, true);
          api.cerebroResultado({ id: 'diag', diag: 'DIAG-CHATGPT t=' + Math.round((Date.now() - t0) / 1000) + 's ' + s });
        } catch {}
      }, 4000);
    }
    const codigoEspera = `(async () => {
      window.__jarvisFila = [];
      const modo = ${JSON.stringify(modo)};
      const trecho = ${JSON.stringify(trecho)};
      const antesInicial = ${JSON.stringify(antesEnvio)};
      const lerBruto = (el) => (el?.innerText || el?.textContent || '').trim();
      // Claude: a mensagem traz, além da resposta, o resumo do raciocínio ("Comparando o desempenho..."), o "Pesquisou na web"
      // e as etiquetas de fonte, tudo em cinza. Só o bloco de texto da resposta (parágrafos, títulos e negritos) é lido; o resto é ignorado.
      const SEL_RESPOSTA = '.standard-markdown, .progressive-markdown, [class*="markdown"]';
      const texto = (el) => {
        if (modo === 'claude' && el && el.querySelectorAll) {
          const blocos = Array.from(el.querySelectorAll(SEL_RESPOSTA)).filter((x) => !(x.parentElement && x.parentElement.closest(SEL_RESPOSTA)));
          const t = blocos.map(lerBruto).filter(Boolean).join('\\n\\n');
          if (t) return t;
        }
        return lerBruto(el);
      };
      // Etiquetas de fonte e links continuam na tela, mas ficam escondidos só no instante da leitura, para não serem falados.
      const ehFonte = (a) => {
        const t = (a.innerText || '').trim();
        if (!t) return false;
        if (a.querySelector('img') || /^(https?:|www\\.)/i.test(t)) return true;
        const bloco = a.closest('p, li, td, h1, h2, h3');
        if (t.length > 60 || !bloco) return false;
        const antesDoLink = document.createRange();
        antesDoLink.setStart(bloco, 0);
        antesDoLink.setEndBefore(a);
        return /[.!?…]["”)]?\\s*$/.test(antesDoLink.toString());
      };
      const semFontes = (ler) => {
        const alvos = new Set(document.querySelectorAll('[data-testid*="citation" i]'));
        document.querySelectorAll('a[href^="http"]').forEach((a) => {
          if (!ehFonte(a)) return;
          let alvo = a;
          while (alvo.parentElement && alvo.parentElement.tagName === 'SPAN' && alvo.parentElement.innerText.trim().length <= 60) alvo = alvo.parentElement;
          alvos.add(alvo);
        });
        const guardados = Array.from(alvos, (el) => [el, el.style.display]);
        guardados.forEach(([el]) => { el.style.display = 'none'; });
        try { return ler(); } finally { guardados.forEach(([el, d]) => { el.style.display = d; }); }
      };
      const limparLinks = (t) => String(t || '').replace(/\\b(?:https?:\\/\\/|www\\.)[^\\s)\\]]*[^\\s)\\].,;!?]/gi, '').replace(/\\(\\s*\\)/g, '').replace(/[ \\t]+([.,;!?])/g, '$1');
      // Vários jeitos de achar as mensagens da IA, do mais preciso ao mais genérico (os sites mudam o visual de tempos em tempos).
      const SELETORES = modo === 'claude'
        ? ['.font-claude-message, [data-testid="assistant-message"], [data-is-streaming]']
        : modo === 'chatgpt'
          ? ['[data-markdown-text-style="assistant-message"]', '[data-chatgpt-copy-reference="1"]']
          : ['[data-message-author-role="assistant"]', 'div.markdown', '.markdown', '[data-testid^="conversation-turn"] article', 'article'];
      let usado = '';
      const lista = () => {
        for (const sel of SELETORES) {
          const vistos = new Set();
          const ts = semFontes(() => Array.from(document.querySelectorAll(sel)).map(texto)).filter((s) => s && !vistos.has(s) && (vistos.add(s), true));
          if (ts.length) { usado = sel; return ts; }
        }
        usado = '';
        return [];
      };
      const gerando = () => !!document.querySelector(modo === 'claude'
        ? '[data-is-streaming="true"], button[aria-label*="Stop" i], button[aria-label*="Parar" i]'
        : '[data-testid="stop-button"], button[aria-label*="Stop" i], button[aria-label*="Parar" i], button[aria-label*="Interromper" i]');

      // Linhas de "etapa" que não devem ser faladas: Pensou por 20s, Processando…, Criando…, Trabalhando…, rótulos da página.
      const PADRAO_STATUS = /^(pensando|processando|trabalhando|analisando|pesquisando|procurando|buscando|criando|gerando|executando|lendo|escrevendo|abrindo|apagando|excluindo|verificando|preparando|carregando|aguardando|organizando|atualizando|configurando|instalando|baixando|salvando|conectando|iniciando|finalizando|thinking|processing|working|analyzing|searching|creating|generating|running|reading|writing|opening|deleting|checking|loading)\\b/i;
      const ehStatus = (s) => {
        if (!s) return false;
        if (/^(pensou|pensando|thought|thinking|trabalhou|worked)\\b.{0,40}\\d+\\s*(s|seg|segundos?|m|min|minutos?|seconds?|minutes?)\\b/i.test(s)) return true;
        if (/^(o\\s+)?(chatgpt|claude)\\s+(disse|said|respondeu|responded)\\s*:?$/i.test(s)) return true;
        if (s.length <= 60 && /^(chatgpt|claude)\\s+(est[áa]|is)\\s+(pensando|thinking|escrevendo|writing|trabalhando|working|processando|processing|pesquisando|searching|analisando|analyzing)\\b/i.test(s)) return true;
        if (/^(voc[êe] disse|you said)\\s*:?$/i.test(s)) return true;
        // Hora e "agora" que a página mostra embaixo da mensagem (ex.: "agora", "15:28", "há 2 min").
        if (/^(agora|now|h[áa]\\s+\\d+\\s*(s|seg|segundos?|min|minutos?|h|horas?)(\\s+atr[áa]s)?|\\d{1,2}:\\d{2}(\\s?[ap]m)?)$/i.test(s)) return true;
        if (/^(resposta mais recente|latest response|pensar|think|copiar|copy|ler em voz alta|read aloud|compartilhar|share)$/i.test(s)) return true;
        if (/pode cometer erros|can make mistakes|pergunte (alguma|qualquer)|ask anything/i.test(s)) return true;
        if (s.length <= 90 && PADRAO_STATUS.test(s) && (!/[.!?]$/.test(s) || /(…|\\.{3})$/.test(s))) return true;
        return false;
      };
      // A resposta direta é falada pelo renderer e não passa novamente pelo Gemini;
      // por isso anúncios, upsell e avisos de cookies também são filtrados aqui.
      const ehPublicidade = (s) => {
        const l = String(s || '').trim();
        if (!l || l.length > 220) return false;
        return /(fazer upgrade|faça upgrade|assine|assinatura|anúncio|anuncios?|publicidade|patrocinad|cookies?|clique aqui|saiba mais|experimente grátis|teste grátis|free trial|subscribe|sponsored|upgrade)/i.test(l);
      };
      // Só no Claude: quando ele pesquisa, a mensagem traz um resumo da atividade, o rótulo "Pesquisou na web" e um ícone solto
      // antes da resposta, e a resposta começa com as mesmas palavras do resumo (o início era falado duas vezes).
      // BEGIN limparRuidoClaude
      const limparRuidoClaude = (linhas) => {
        const norm = (s) => s.toLowerCase().replace(/[^\\p{L}\\p{N}]+/gu, ' ').trim();
        const ehAtividade = (s) => /^(pesquisou|buscou|pesquisando|buscando|searched|searching)\\b[^.!?]{0,50}$/i.test(s);
        const ehSimbolo = (s) => /^[^\\p{L}\\p{N}]{1,3}$/u.test(s);
        // Tira "Pesquisou na web" e também a linha logo depois dele quando for o texto da busca (ex.: "bitcoin price today December 20 2026").
        const sem = (ls) => {
          let depoisDeBusca = false;
          return ls.filter((l) => {
            const s = l.trim();
            if (!s) return true;
            if (ehAtividade(s)) { depoisDeBusca = true; return false; }
            if (depoisDeBusca) { depoisDeBusca = false; if (s.length <= 100 && !/[.!?:…]$/.test(s)) return false; }
            return !ehSimbolo(s);
          });
        };
        const primeira = linhas.findIndex((l) => ehAtividade(l.trim()));
        if (primeira < 0) return sem(linhas);
        const resposta = sem(linhas.slice(primeira));
        const topo = sem(linhas.slice(0, primeira)).filter((l) => {
          const k = norm(l).slice(0, 25);
          return k.length < 20 || !resposta.some((o) => norm(o).startsWith(k));
        });
        return topo.concat(resposta);
      };
      // Linha igual à anterior (ex.: o título de uma receita que aparece duas vezes seguidas) é falada uma vez só.
      const tirarRepetidas = (linhas) => {
        const norm = (s) => s.toLowerCase().replace(/[^\\p{L}\\p{N}]+/gu, ' ').trim();
        let anterior = '';
        return linhas.filter((l) => {
          const k = norm(l);
          if (!k) return true;
          const igual = k.length >= 4 && k === anterior;
          anterior = k;
          return !igual;
        });
      };
      // END limparRuidoClaude
      const limparFala = (t) => {
        // A página coloca um cabeçalho escondido ("O Claude respondeu: ...") com um resumo colado antes da resposta de verdade.
        // Quando ele vem com texto na mesma linha, tudo até a primeira linha em branco é cabeçalho e não é falado.
        const semCabecalho = (txt) => {
          const s = String(txt || '');
          const m = /^\\s*(?:o\\s+)?(?:chatgpt|claude)\\s+(?:disse|said|respondeu|responded)\\s*:[ \\t]*/i.exec(s);
          if (!m) return s;
          const resto = s.slice(m[0].length);
          if (!resto || resto[0] === '\\n') return resto;
          const k = resto.search(/\\n[ \\t]*\\n/);
          return k >= 0 ? resto.slice(k) : (gerando() ? '' : resto);
        };
        // Cabeçalhos e delimitadores técnicos nunca devem chegar à voz.
        t = String(t || '')
          .replace(/(^|\\n)[ \\t]*(?:o\\s+)?(?:chatgpt|claude)\\s+(?:disse|said|respondeu|responded)\\s*:[ \\t]*/gi, '$1')
          .replace(/\\[\\[\\/?RESULTADO\\]\\]/gi, '');
        let linhas = semCabecalho(t).split('\\n').filter((l) => !ehStatus(l.trim()) && !ehPublicidade(l));
        if (modo === 'claude') linhas = tirarRepetidas(limparRuidoClaude(linhas));
        return linhas.join('\\n').replace(/\\n{3,}/g, '\\n\\n').trim();
      };
      // A resposta de verdade começa depois do rótulo "ChatGPT disse:" (tudo antes dele é etapa/pensamento).
      const MARCADOR = /^(o\\s+)?(chatgpt|claude)\\s+(disse|said|respondeu|responded)\\s*:?\\s*$/im;
      let temMarcador = false;
      // Último recurso: tudo o que aparece na página depois do pedido enviado (sem menu lateral e sem rodapé).
      const depoisDoPedido = () => {
        // No ChatGPT, não varre o texto geral da página: isso pode capturar anúncios ou mensagens antigas.
        // Se os seletores próprios não encontrarem a resposta, é mais seguro falhar do que falar conteúdo aleatório.
        if (modo === 'chatgpt') { temMarcador = false; return ''; }
        const corpo = semFontes(() => document.body.innerText || '');
        const i = trecho ? corpo.lastIndexOf(trecho) : -1;
        if (i < 0) { temMarcador = false; return ''; }
        let resto = corpo.slice(i + trecho.length);
        const m = MARCADOR.exec(resto);
        temMarcador = !!m;
        if (m) resto = resto.slice(m.index + m[0].length);
        return limparFala(resto);
      };
      const diag = (via) => JSON.stringify({
        via, seletor: usado, parando: gerando(), marcador: temMarcador,
        contagens: Object.fromEntries(SELETORES.map((s) => [s.slice(0, 40), document.querySelectorAll(s).length])),
        testids: Array.from(new Set(Array.from(document.querySelectorAll('[data-testid]')).map((e) => e.getAttribute('data-testid')))).slice(0, 14)
      });
      const corpoAntes = document.body.innerText || '';
      // Avisos de limite de uso do plano. Só conta se aparecerem mais vezes do que antes do pedido (conversa antiga não conta).
      const RE_LIMITE = /(hit (your|the) (usage |message |free )?limit|usage limit|limit reached|reached (your|the) [a-z ]{0,20}limit|out of (free )?messages|atingiu (o|seu) limite|excedeu o limite|limite de (uso|mensagens)|limite atingido)/gi;
      const contarLimite = (t) => (String(t || '').match(RE_LIMITE) || []).length;
      const limiteAntes = contarLimite(corpoAntes);
      const antes = antesInicial.length ? antesInicial : [];
      const ultimoAntes = antes[antes.length - 1] || '';
      let anterior = '', via = '', emitido = 0;
      let mudouEm = Date.now();
      const inicio = Date.now();
      let corpoAnterior = corpoAntes;
      let corpoEstavel = 0;
      // Modo Claude: só o texto entre [[RESULTADO]] e [[/RESULTADO]] é falado (vale a última marca encontrada).
      const ABRE = '[[RESULTADO]]', FECHA = '[[/RESULTADO]]';
      const extrair = (t) => {
        t = String(t || '').split(ABRE + ' e ' + FECHA).join(''); // ignora as marcas citadas no próprio aviso
        const a = t.lastIndexOf(ABRE);
        if (a < 0) return null;
        let r = t.slice(a + ABRE.length);
        const b = r.indexOf(FECHA);
        if (b >= 0) r = r.slice(0, b);
        return { texto: r.trim(), fechado: b >= 0 };
      };
      let planoAnterior = '', planoMudouEm = Date.now(), fechado = false;
      // Entrega à fila de fala só o que já terminou de aparecer (frases completas); no fim entrega o resto.
      const empurrar = (fala, fim) => {
        if (fala.length < emitido) emitido = fala.length;
        const resto = fala.slice(emitido);
        let corte = 0;
        if (fim) corte = resto.length;
        else {
          // Fim de frase = . ! ? … seguido de espaço (menos numeração de lista tipo "1."), ou quebra de linha.
          const re = /((?<!(?:^|\\n)\\s*\\d{1,2})[.!?…]["”')\\]]*\\s)|\\n/g;
          let m;
          while ((m = re.exec(resto))) corte = m.index + m[0].length;
        }
        const pedaco = resto.slice(0, corte);
        if (pedaco.trim()) window.__jarvisFila.push(pedaco);
        emitido += corte;
      };
      for (let i = 0; i < 1500; i++) {
        // Cancelado pelo usuário: aperta o botão de parar do site (para de gastar o plano) e sai na hora.
        if (window.__jarvisCancelar) {
          try {
            const parar = document.querySelector('[data-testid="stop-button"], button[aria-label*="Stop" i], button[aria-label*="Parar" i], button[aria-label*="Interromper" i]');
            if (parar) parar.click();
          } catch (e) {}
          throw new Error('Tarefa cancelada.');
        }
        const atual = lista();
        const ultimoMsg = atual[atual.length - 1] || '';
        let fala = '';
        if (ultimoMsg && ultimoMsg !== ultimoAntes) { fala = limparFala(ultimoMsg); via = 'mensagem'; }
        else { fala = depoisDoPedido(); via = temMarcador ? 'depois-do-marcador' : 'depois-do-pedido'; }
        let streamOk = true;
        { // vale para todos os cérebros
          const novas = atual.filter((m) => !antes.includes(m)).join('\\n');
          const m = extrair(novas) || extrair(depoisDoPedido());
          if (m) { fala = limparLinks(m.texto); via = 'resultado'; fechado = m.fechado; }
          else {
            // Sem marcadores, usa a resposta capturada; o fallback agora também atende ao ChatGPT.
            streamOk = false;
            if (modo === 'chatgpt' && false) {
              fala = '';
              planoAnterior = '';
            } else {
              // Plano B dos outros cérebros: não fala enquanto escreve; só depois que termina, fala o último bloco.
              const plano = limparLinks(via === 'mensagem' ? fala : fala.split('\\n\\n').pop().trim());
              if (plano !== planoAnterior) { planoAnterior = plano; planoMudouEm = Date.now(); }
              if (plano && !gerando() && Date.now() - planoMudouEm >= 3000 && (via === 'mensagem' || Date.now() - inicio >= 6000)) {
                fala = plano; anterior = fala; mudouEm = Date.now() - 5000;
              } else fala = '';
            }
          }
        }
        if (fala !== anterior) { anterior = fala; mudouEm = Date.now(); }
        const parado = Date.now() - mudouEm;
        const podeFalar = via !== 'depois-do-pedido';
        if (streamOk && podeFalar && fala) empurrar(fala, false);
        // Página parou de escrever: já fala o que sobrou (última frase, sem esperar a confirmação final).
        if (podeFalar && fala && parado >= 500 && !gerando()) empurrar(fala, true);
        const corpoAtual = document.body.innerText || '';
        if (corpoAtual === corpoAnterior) corpoEstavel++; else { corpoAnterior = corpoAtual; corpoEstavel = 0; }
        const cresceu = corpoAtual.length > corpoAntes.length + 30;
        // Limite de uso ou conta que não responde: avisa logo, em vez de esperar o tempo acabar.
        {
          const decorrido = Date.now() - inicio;
          const comResposta = via === 'mensagem' || via === 'resultado';
          const semTexto = !fala && !planoAnterior;
          if (!gerando() && !comResposta && decorrido >= 3000 && String(fala).length < 300 && contarLimite(corpoAtual) > limiteAntes) {
            throw new Error('O ' + ${JSON.stringify(site.nome)} + ' atingiu o limite de uso do plano. Tente de novo mais tarde.');
          }
          if (!gerando() && semTexto && decorrido >= 20000) {
            throw new Error(contarLimite(corpoAtual) > 0
              ? 'O ' + ${JSON.stringify(site.nome)} + ' atingiu o limite de uso do plano. Tente de novo mais tarde.'
              : 'O ' + ${JSON.stringify(site.nome)} + ' não começou a responder. Confira se a conta está logada e se o plano não chegou ao limite.');
          }
        }
        // O sinal principal é o botão de parar sumir; o texto parado por um tempinho é só uma segurança extra.
        const espera = via === 'resultado' ? (fechado ? 1000 : 2500) : via === 'mensagem' ? 1000 : (via === 'depois-do-marcador' ? 2500 : 3000);
        if (fala && parado >= espera && !gerando() && (via === 'mensagem' || via === 'resultado' || cresceu) && (podeFalar || Date.now() - inicio >= 6000)) {
          if (podeFalar) empurrar(fala, true);
          return { texto: fala, diag: diag(via) };
        }
        if (modo !== 'chatgpt' && i >= 80 && corpoEstavel >= 24 && !gerando() && cresceu) {
          const novo = limparFala(corpoAtual.slice(Math.max(0, corpoAtual.length - 12000)));
          if (novo) return { texto: novo, diag: diag('pagina-inteira') };
        }
        await new Promise(r => setTimeout(r, 200));
      }
      throw new Error('A página não terminou a resposta a tempo.');
    })()`;
    let r;
    try {
      for (let tentativa = 0; ; tentativa++) {
        try {
          r = await v.executeJavaScript(codigoEspera, true);
          break;
        } catch (e) {
          if (tentativa >= 2 || !FRAME_MORTO.test(String((e && e.message) || e))) throw e;
          if (id && cancelados.has(id)) throw new Error('Tarefa cancelada.');
          status.textContent = 'A página atualizou, retomando a leitura…';
          await esperar(1200);
          await esperarPagina(v, id);
        }
      }
    } finally {
      clearInterval(relogio);
    }
    // Última entrega da fila (o que sobrou da resposta) antes de avisar que terminou.
    while (ocupado) await esperar(20);
    await esvaziarFala();
    ultimoDiag = r.diag || '';
    return r.texto;
  }
  function abrir() {
    if (aberto) return;
    clearTimeout(timerFechaAnim); timerFechaAnim = 0;
    painel.classList.remove('oculto'); aberto = true; document.body.dataset.painel = 'aberto'; api.navegadorEstado(true);
    painel.hidden = false; painel.classList.remove('saindo'); void painel.offsetWidth; painel.classList.add('on'); avatar.classList.add('recolhe');
    clearTimeout(esconder); esconder = setTimeout(() => { if (aberto) avatar.style.display = 'none'; }, 480); setInterativo(true);
    setTimeout(() => { const s = SITES[cerebro]; if (!s || s.tipo !== 'gemini') endereco.focus(); }, 480);
  }
  function fechar() {
    if (!aberto) return;
    aberto = false; clearTimeout(esconder); clearTimeout(timerFechaAnim);
    document.body.dataset.painel = ''; api.navegadorEstado(false); setInterativo(false);
    painel.classList.remove('on'); painel.classList.add('saindo'); avatar.style.display = ''; void avatar.offsetWidth; avatar.classList.remove('recolhe');
    window.dispatchEvent(new Event('painel-fechado'));
    timerFechaAnim = setTimeout(() => {
      timerFechaAnim = 0;
      if (aberto) return;
      painel.classList.remove('saindo');
      // Gemini não fica na memória depois de fechado.
      if (SITES[cerebro] && SITES[cerebro].tipo === 'gemini') desmontarView();
      // Mantém a conta selecionada carregada em .oculto (evita display:none que mata o WebFrame).
      atualizarModoOculto();
    }, 320);
  }
  // Clique no painel do cérebro do HUD (avatar-paineis.js): no cérebro web abre o painel do navegador;
  // no OpenCode local, reabre o painel de resultado da última tarefa (se ainda não há resultado, aviso curto).
  function avisarCerebro(texto) {
    aviso = texto;
    clearTimeout(timerAviso); atualizarCerebro();
    timerAviso = setTimeout(() => { timerAviso = 0; aviso = ''; atualizarCerebro(); }, 3000);
  }
  function abrirPeloCerebro() {
    const site = SITES[cerebro] || SITES.claude;
    if (site.local) {
      api.abrirResultado().then((ok) => {
        if (!ok) avisarCerebro('Ainda não há resultado do OpenCode.');
      }).catch(() => avisarCerebro('Ainda não há resultado do OpenCode.'));
      return;
    }
    abrir();
    garantirView();
  }
  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || e.source !== avatar.contentWindow) return;
    if (d.__jarvis_ready) atualizarCerebro();
    if (d.__jarvis_abrir_cerebro) abrirPeloCerebro();
    if (typeof d.__jarvis_cerebro_escolher === 'string') api.escolherCerebro(d.__jarvis_cerebro_escolher);
    if (d.__jarvis_cerebro_liberar) api.liberarCerebro();
  });
  $('navegador-fechar').addEventListener('click', fechar);
  form.addEventListener('submit', (e) => { e.preventDefault(); navegar(endereco.value); });
  $('navegador-voltar').addEventListener('click', () => view && view.canGoBack() && view.goBack());
  $('navegador-avancar').addEventListener('click', () => view && view.canGoForward() && view.goForward());
  $('navegador-recarregar').addEventListener('click', () => { const v = garantirView(); v.reload(); });
  // Esconde o aviso de "faça upgrade" do ChatGPT (conversa longa). Só afeta a exibição; a conversa não muda.
  const ESCONDER_UPSELL = `(() => {
    if (window.__jarvisSemUpsell) return;
    window.__jarvisSemUpsell = true;
    const re = /esquecer detalhes das mensagens anteriores|mais contexto em todas as conversas|forget details (from|of) earlier messages|more context in all conversations/i;
    setInterval(() => {
      try {
        if (!document.body || !re.test(document.body.innerText)) return;
        for (const el of document.querySelectorAll('div, p, span')) {
          if (el.childElementCount > 0 || !re.test(el.textContent || '')) continue;
          let caixa = el;
          while (caixa.parentElement && caixa.parentElement !== document.body
            && caixa.parentElement.innerText.length < 320
            && !caixa.parentElement.querySelector('textarea, [contenteditable="true"], article, [data-message-author-role]')) {
            caixa = caixa.parentElement;
          }
          caixa.style.setProperty('display', 'none', 'important');
        }
      } catch (e) {}
    }, 1500);
  })();`;
  // DIAGNÓSTICO TEMPORÁRIO (remover depois do conserto): só lê a página do ChatGPT, não muda nada nela.
  const DIAG_CHATGPT = `(() => {
    try {
      const cur = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ').filter(Boolean).slice(0, 3).join('.') : '');
      const attrs = (e) => Array.from(e.attributes).filter((a) => a.name.indexOf('data-') === 0 || a.name === 'role' || a.name === 'aria-label').map((a) => a.name + '=' + String(a.value).slice(0, 24)).slice(0, 4).join(',');
      const desc = (e) => cur(e) + (attrs(e) ? '[' + attrs(e) + ']' : '');
      const caminho = (e) => { const out = []; for (let n = e, i = 0; n && n !== document.body && i < 7; n = n.parentElement, i++) out.push(desc(n)); return out.join(' < '); };
      const dBotao = (b) => (b.getAttribute('aria-label') || '') + '|' + (b.getAttribute('data-testid') || '') + '|' + (b.id || '') + '|' + (b.disabled ? 'off' : 'on') + '|' + (b.innerText || '').trim().slice(0, 12);
      const area = document.querySelector('main') || document.body;
      const ps = Array.from(area.querySelectorAll('p, li')).filter((p) => !p.closest('nav, aside, form, header, footer') && (p.innerText || '').trim().length > 20);
      const ultimo = ps[ps.length - 1];
      const caixa = document.querySelector('#prompt-textarea, [contenteditable="true"], textarea');
      let zona = caixa; for (let i = 0; zona && i < 4; i++) zona = zona.parentElement;
      const form = caixa && (caixa.closest('form') || zona);
      const botoes = form ? Array.from(form.querySelectorAll('button')).map(dBotao).slice(0, 12) : [];
      const parar = Array.from(document.querySelectorAll('button')).filter((b) => /stop|parar|interromp|cancel/i.test((b.getAttribute('aria-label') || '') + (b.getAttribute('data-testid') || ''))).map(dBotao).slice(0, 5);
      const q = (s) => document.querySelectorAll(s).length;
      const contagens = { role: q('[data-message-author-role]'), turn: q('[data-turn]'), turnid: q('[data-turn-id]'), msgid: q('[data-message-id]'), section: q('section'), article: q('article'), markdown: q('[class*="markdown"]'), prose: q('[class*="prose"]'), testid: q('[data-testid]') };
      const corpo = document.body.innerText || '';
      return JSON.stringify({ botoes, parar, contagens, ultimoP: ultimo ? (ultimo.innerText || '').trim().slice(0, 40) : '', caminho: ultimo ? caminho(ultimo) : '', len: corpo.length, fim: corpo.slice(-90) });
    } catch (e) { return 'erro ' + e.message; }
  })()`;
  document.addEventListener('keydown', (e) => { if (aberto && e.key === 'Escape') { e.preventDefault(); fechar(); } });
  api.on('painel-fechar', fechar);
  api.on('status', (payload) => {
    if (payload && payload.status === 'off' && aberto && !(emTarefa && cerebroDaTarefa === 'gemini')) fechar();
  });
  api.on('cerebro-cancelar', (id) => {
    if (!id) return;
    if (cancelados.size > 100) cancelados.clear();
    cancelados.add(id);
    // Se o pedido já está rodando na página, avisa a página para parar e liberar a fila.
    if (id === idAtual && view) { try { view.executeJavaScript('window.__jarvisCancelar = true', true).catch(() => {}); } catch {} }
  });
  api.on('cerebro-pedido', ({ id, prompt, cerebro: escolhido }) => {
    // Cada pedido usa o cérebro marcado no menu no momento em que foi enviado.
    // O painel só aparece quando a tarefa termina com sucesso (10 s na tela, depois fecha sozinho).
    // No Gemini (Nano Banana) o painel fica aberto o tempo todo, inclusive depois da imagem pronta.
    const eraGemini = !!(SITES[escolhido] && SITES[escolhido].tipo === 'gemini');
    fila = fila.then(async () => {
      // Pedido cancelado enquanto esperava na fila: nem começa.
      if (cancelados.has(id)) { cancelados.delete(id); return false; }
      emTarefa++;
      idAtual = id;
      try {
        if (escolhido && escolhido !== cerebro) escolherCerebro(escolhido);
        cerebroDaTarefa = cerebro;
        const desmontado = new Promise((_, reject) => { abortarAtual = () => reject(new Error('O painel do cérebro foi fechado antes de terminar.')); });
        const text = await Promise.race([enviarParaCerebro(prompt, id), desmontado]);
        if (cancelados.has(id)) return false; // cancelado bem no final: o main já desistiu desse pedido
        api.cerebroResultado({ id, text, diag: ultimoDiag });
        return true;
      } catch (error) {
        // Se foi cancelado, o main já respondeu "Tarefa cancelada." — não manda erro por cima.
        if (!cancelados.has(id)) api.cerebroResultado({ id, error: error.message || String(error) });
        return false;
      } finally { emTarefa--; idAtual = null; abortarAtual = null; cancelados.delete(id); }
    }).then((ok) => {
      if (pendente) {
        const nome = pendente; pendente = '';
        escolherCerebro(nome);
        abrirGemini();
        return;
      }
      if (eraGemini) return; // o painel do Gemini abre no início e só fecha quando o usuário fechar
      if (ok) mostrarResultado(); else esconderOculto();
    }).catch(() => {});
  });
})();
