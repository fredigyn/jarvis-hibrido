'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const {
  app, BrowserWindow, Menu, Tray, Notification, dialog, ipcMain, screen,
  globalShortcut, safeStorage, session, protocol, net, shell, clipboard
} = require('electron');

// Ao mudar o nome do app, traz configurações, logins e logs da versão anterior (Open Jarvis).
try {
  const appData = process.env.APPDATA || app.getPath('appData');
  const antigo = path.join(appData, 'Open Jarvis');
  const novo = path.join(appData, 'Jarvis Híbrido');
  if (fs.existsSync(antigo)) {
    if (!fs.existsSync(novo)) {
      fs.renameSync(antigo, novo);
    } else if (!fs.existsSync(path.join(novo, 'settings.json')) && fs.existsSync(path.join(antigo, 'settings.json'))) {
      // Se o Electron já criou a pasta nova vazia, move o conteúdo da anterior para dentro dela.
      for (const item of fs.readdirSync(antigo)) {
        const destino = path.join(novo, item);
        if (!fs.existsSync(destino)) fs.renameSync(path.join(antigo, item), destino);
      }
    }
  }
} catch {}

const { createStore } = require('./settings');
const { OpenCode } = require('./opencode');
const { criarCerebroOpenCode } = require('./cerebro-opencode');
const { LiveSession } = require('./gemini');
const { VOICES } = require('./voices');
const { PERSONALIDADE_PADRAO } = require('./personalidade');
const { iniciarPainelServer, pararPainelServer } = require('./painel-server');
const { VozClonada } = require('./voz-clonada');
const { VozApi } = require('./voz-api');
const { CEREBROS, resolverCerebro } = require('./cerebros');
const { limparPedido } = require('./seguranca');
const { criarDesktopCommander } = require('./desktop-commander');
const { criarCapturaTela } = require('./captura-tela');
const { criarGravacoes } = require('./gravacoes');
const { criarVigia } = require('./vigia-janela');
const { criarFundo } = require('./fundo-janela');
const { ehPedidoDeImagem } = require('./pedido-imagem');

const ROOT = path.join(__dirname, '..');
const ICON = path.join(ROOT, '..', 'assets', 'icon.png');
const ORB_SIZES = [
  { label: '1 · Mínimo', value: 1 },
  { label: '2 · Pequeno', value: 2 },
  { label: '3 · Médio', value: 3 },
  { label: '3,5 · Médio-grande', value: 3.5 },
  { label: '4 · Grande', value: 4 },
  { label: '4,5 · Muito grande', value: 4.5 },
  { label: '5 · Máximo', value: 5 },
  { label: '5,5 · Extra', value: 5.5 }
];

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Mantem a janela "viva" quando outra janela a cobre ou quando ha gravacao de tela (senao a fala picota).
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-background-timer-throttling');
// Todo o app (janela, rosto holografico, paineis) usa a placa de video integrada; a RTX 4060 fica livre para o servidor da voz clonada.
app.commandLine.appendSwitch('force_high_performance_gpu');   // TESTE de fluidez: usa a RTX 4060 (antes: force_low_power_gpu)
app.setAppUserModelId('local.jarvis.hibrido');

let store, opencode, cerebroOpencode, live, voz, orb, settingsWin, tray;
let muted = false;
let micOpen = false;
let pttActive = false;
let running = 0;
let marcarFala = false; let marcarAudio = false; // só para o registro: mede quanto o Gemini e a voz levam depois do resultado
let calarGemini = 0; // até esta hora (ms) a fala do Gemini é descartada: a resposta já foi lida direto, sem repetir
let ignorarSaidaVoz = false; // mantém a saída muda após interrupção até o próximo turno do usuário
const lidosDireto = new Set(); // pedidos cuja resposta já foi lida em voz alta, frase por frase, enquanto aparecia na página
let cerebroSeq = 0;
const cerebroWaiters = new Map();
const aborts = new Map();
const orphaned = new Set(); // chamadas que o Gemini descartou: o resultado vira notificação

const log = (...args) => {
  try { fs.appendFileSync(path.join(app.getPath('userData'), 'jarvis.log'), `${new Date().toISOString()} ${args.join(' ')}\n`); } catch {}
};
const toOrb = (channel, data) => { if (orb && !orb.isDestroyed()) orb.webContents.send(channel, data); };
const notify = (title, body) => { if (Notification.isSupported()) new Notification({ title, body: String(body).slice(0, 400), icon: ICON }).show(); };
const vigia = criarVigia({ getOrb: () => orb, getStore: () => store, toOrb });
const fundo = criarFundo(log);
const dc = criarDesktopCommander({ pastaDeDados: () => app.getPath('userData'), log, notify });
const { verTela, verTelaFerramenta } = criarCapturaTela({
  getOrb: () => orb, getLive: () => live, toOrb, notify, log,
  // O print vai ao cérebro pelo mesmo caminho das tarefas. Pelo botão não há chamada do Gemini: o resultado chega como mensagem nova.
  enviarAoCerebro: (call, tarefa, semChamada) => { if (semChamada) orphaned.add(call.id); return delegate(call, tarefa); }
});
const gravacoes = criarGravacoes({ shell, pastaVideos: () => app.getPath('videos'), log, notify });

// Enquanto um painel interativo está aberto, uso o Esc como atalho global
// (a janela do orbe normalmente não recebe teclado).
let navegadorAberto = false;
const pedidosImagem = new Set(); // pedidos em andamento no Gemini: fechar o painel cancela
// Modo imagem: o Gemini vira o cérebro ativo só enquanto o painel estiver aberto; depois volta o anterior.
function ativarModoImagem() {
  const atual = resolverCerebro(store.get('cerebro'));
  if (atual !== 'gemini') {
    // O cérebro anterior fica salvo em disco: se o app fechar no meio, ele volta na próxima abertura.
    store.set({ cerebroAnterior: atual, cerebro: 'gemini' });
    toOrb('cerebro', 'gemini');
    log('modo imagem: Gemini/Nano Banana ativado');
  }
  toOrb('painel-abrir');
}
function restaurarCerebroImagem() {
  const anterior = store.get('cerebroAnterior');
  if (!anterior) return;
  const emImagem = resolverCerebro(store.get('cerebro')) === 'gemini';
  store.set(emImagem ? { cerebro: anterior, cerebroAnterior: '' } : { cerebroAnterior: '' });
  if (!emImagem) return;
  toOrb('cerebro', anterior);
  log('modo imagem encerrado: cérebro', anterior);
}
function navegadorEstado(aberto) {
  aberto = !!aberto;
  if (aberto === navegadorAberto) return;
  navegadorAberto = aberto;
  if (aberto) {
    // O painel do navegador é para usar na hora: sobe acima das outras janelas mesmo com o Jarvis no fundo.
    if (!store.get('alwaysOnTop') && orb && !orb.isDestroyed() && orb.isVisible()) orb.moveTop();
  } else {
    pedidosImagem.forEach((c) => c.abort());
    restaurarCerebroImagem();
    manterNoFundo();
  }
  atualizarEsc();
}

// Painel de resultado do cérebro OpenCode local (fica aberto por 12 s e fecha sozinho ou com clique/Esc).
let resultadoAberto = false;
let ultimoResultadoOpenCode = null; // guardado para reabrir pelo clique no painel do cérebro no HUD
function resultadoEstado(aberto) {
  aberto = !!aberto;
  if (aberto === resultadoAberto) return;
  resultadoAberto = aberto;
  atualizarEsc();
}

// Teclado (apertar para falar): segurar Seta para cima + Seta para baixo ao mesmo tempo abre o microfone; soltou, fecha.
// So vigia as teclas enquanto a conversa esta ligada; as setas continuam normais nos outros programas.
let teclasMic = null;
function atualizarTeclasMic() {
  if (!teclasMic) {
    const { criarTeclasMic } = require('./teclas-mic');
    teclasMic = criarTeclasMic((apertado) => { if (live.status === 'on') setPttActive(apertado); }, (...a) => log(...a));
  }
  if (live.status === 'on') teclasMic.iniciar();
  else teclasMic.parar();
}

// Esc global, só enquanto faz diferença: com um painel aberto fecha o painel;
// com tarefa rodando cancela a tarefa (a janela do orbe não recebe teclado, por isso o atalho é global).
let escAtivo = false;
function atualizarEsc() {
  atualizarTeclasMic();
  const quer = resultadoAberto || navegadorAberto || running > 0 || live.status === 'on';
  if (quer === escAtivo) return;
  escAtivo = quer;
  if (quer) {
    globalShortcut.register('Escape', () => {
      if (resultadoAberto) toOrb('resultado-fechar');
      else if (navegadorAberto) toOrb('painel-fechar');
      else if (live.status === 'on') interromperTudo();
      else if (running > 0) cancelarTarefas();
    });
  } else {
    globalShortcut.unregister('Escape');
  }
}
function cancelarTarefas() { aborts.forEach((c) => c.abort()); if (voz) voz.stop(); }

// Ação única: interrompe a fala atual e cancela qualquer pedido delegado em andamento.
function interromperTudo() {
  aborts.forEach((c) => c.abort());
  if (voz) voz.stop();
  ignorarSaidaVoz = true;
  toOrb('interrupted');
  log('fala interrompida e pedidos em andamento cancelados');
}

function pedirAoCerebro(prompt, signal, info) {
  const idCerebro = resolverCerebro(store.get('cerebro'));
  if (info) info.cerebro = idCerebro;
  // Cérebro OpenCode: roda local, direto no servidor do OpenCode (modelo configurado nele, ex.: DeepSeek).
  if (idCerebro === 'opencode') return cerebroOpencode.pedir(limparPedido(prompt), signal, info);
  if (!orb || orb.isDestroyed()) return Promise.reject(new Error('O painel do cérebro ainda não está disponível.'));
  const id = `cerebro-${Date.now()}-${++cerebroSeq}`;
  if (info) info.id = id;
  return new Promise((resolve, reject) => {
    let terminou = false;
    const limpar = () => { if (signal) signal.removeEventListener('abort', cancelar); };
    const cancelar = () => {
      if (terminou) return;
      terminou = true;
      cerebroWaiters.delete(id);
      clearTimeout(timer);
      toOrb('cerebro-cancelar', id);
      const err = new Error('Tarefa cancelada.');
      err.name = 'AbortError';
      reject(err);
    };
    const timer = setTimeout(() => {
      terminou = true;
      cerebroWaiters.delete(id);
      limpar();
      reject(new Error('A página web (cérebro) demorou demais para responder.'));
    }, 300000);
    cerebroWaiters.set(id, { resolve: (v) => { terminou = true; limpar(); resolve(v); }, reject: (e) => { terminou = true; limpar(); reject(e); }, timer });
    if (signal) {
      if (signal.aborted) cancelar();
      else signal.addEventListener('abort', cancelar, { once: true });
    }
    toOrb('cerebro-pedido', { id, prompt: limparPedido(prompt), cerebro: idCerebro });
  });
}

function secureWindow(options, preload, page) {
  const win = new BrowserWindow({
    ...options,
    icon: ICON,
    webPreferences: {
      preload: path.join(ROOT, 'preload', preload),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true,
      backgroundThrottling: false
    }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadURL(`app://jarvis/${page}`);
  return win;
}

function createOrb() {
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const { x, y, width, height } = display.workArea;
  orb = secureWindow({
    x, y, width, height,
    frame: false, transparent: true, resizable: false, maximizable: false, fullscreenable: false,
    hasShadow: false, skipTaskbar: true, show: false, title: 'Jarvis Híbrido',
    backgroundColor: '#00000000', roundedCorners: false
  }, 'orb.js', 'orb.html');
  orb.setBackgroundColor('#00000000');
  applyOnTop();
  orb.setIgnoreMouseEvents(true, { forward: true });
  orb.once('ready-to-show', () => { orb.show(); vigia.vigiar(); });
  // Sempre que aparece ou ganha foco, o Windows levanta a janela: devolve para o fundo (menos com o painel do navegador aberto).
  orb.on('show', manterNoFundo);
  orb.on('focus', manterNoFundo);
  orb.on('blur', manterNoFundo);
  orb.webContents.on('render-process-gone', () => { live.stop(); navegadorEstado(false); resultadoEstado(false); orb.reload(); });
  // Só um recarregamento da própria janela fecha os painéis: o <webview> carregando um site não conta.
  orb.webContents.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) { navegadorEstado(false); resultadoEstado(false); } });
  orb.webContents.on('did-finish-load', () => vigia.vigiar());
}

// O Jarvis fica no fundo por padrão: atrás das outras janelas, sobre o papel de parede.
// "Sempre no topo" ligado manda para cima; o painel do navegador aberto também fica por cima.
function manterNoFundo() {
  if (!orb || orb.isDestroyed() || !orb.isVisible()) return;
  if (store.get('alwaysOnTop') || navegadorAberto) return;
  fundo.mandar(orb);
}

function applyOnTop() {
  const topo = !!store.get('alwaysOnTop');
  orb.setAlwaysOnTop(topo, 'screen-saver');
  if (topo) vigia.parar();
  else {
    vigia.vigiar();
    if (navegadorAberto) orb.moveTop();
    else manterNoFundo();
  }
}

function showOrb() { orb.show(); applyOnTop(); }
function toggleOrb() { if (orb.isVisible()) { live.stop(); navegadorEstado(false); resultadoEstado(false); vigia.parar(); orb.hide(); } else showOrb(); }

function setOrbSize(value) {
  store.set({ orbSize: value });
  toOrb('orb-size', value);
}

function applyLoginItem() {
  app.setLoginItemSettings({
    openAtLogin: store.get('startWithWindows'),
    path: process.execPath,
    args: app.isPackaged ? [] : [app.getAppPath()]
  });
}

function toggleConversation() {
  if (live.status === 'off') {
    micOpen = false;
    pttActive = false;
    dc.iniciar();
    muted = true;
    toOrb('mic-open', false);
    toOrb('mute', true);
    live.start();
  } else live.stop();
}

function setMuted(value) {
  muted = value;
  if (muted) live.endAudio();
  toOrb('mute', muted);
}

function configurarVoz() {
  if (voz) voz.shutdown();
  const mode = store.get('voiceMode');
  if (mode === 'clonada') {
    voz = new VozClonada({ onAudio: (data) => { if (ignorarSaidaVoz) return; if (marcarAudio) { marcarAudio = false; log('primeiro áudio (voz clonada)'); } toOrb('audio', data); }, log });
    voz.setEnabled(true);
  } else if (mode === 'fish' || mode === 'elevenlabs') {
    voz = new VozApi({ getSettings: () => ({
      voiceMode: store.get('voiceMode'), fishApiKey: store.get('fishApiKey'), fishVoiceId: store.get('fishVoiceId'),
      elevenLabsApiKey: store.get('elevenLabsApiKey'), elevenLabsVoiceId: store.get('elevenLabsVoiceId')
    }), onAudio: (data) => { if (!ignorarSaidaVoz) toOrb('audio', data); }, log });
    voz.setEnabled(true);
  } else voz = null;
}

function setVoiceMode(mode) {
  if (!['gemini', 'clonada', 'fish', 'elevenlabs'].includes(mode)) return;
  store.set({ voiceMode: mode });
  configurarVoz();
  if (live && live.status !== 'off') { live.stop(); live.start(); }
}

function setPttActive(active) {
  pttActive = !!active;
  if (live.status === 'on') setMuted(!(micOpen || pttActive));
}

function toggleMicOpen() {
  if (live.status !== 'on') return;
  micOpen = !micOpen;
  setMuted(!(micOpen || pttActive));
  toOrb('mic-open', micOpen);
  log('microfone aberto', micOpen ? 'ativado' : 'desativado');
}

function openSettings() {
  if (settingsWin) return settingsWin.focus();
  settingsWin = secureWindow({
    width: 560, height: 900, title: 'Jarvis Híbrido — Configurações',
    autoHideMenuBar: true, backgroundColor: '#0b0d12'
  }, 'settings.js', 'settings.html');
  settingsWin.setMenu(null);
  settingsWin.on('closed', () => { settingsWin = null; });
}

// O OpenCode só pede permissão para ações que ele mesmo não libera sozinho (configuração dele).
// O padrão é Negar; o usuário libera uma vez se quiser.
async function askPermission(req) {
  const detail = [req.action || req.permission || req.title, ...(req.resources || req.patterns || [])]
    .filter(Boolean).join('\n') || JSON.stringify(req);
  const { response } = await dialog.showMessageBox({
    type: 'question', title: 'Jarvis Híbrido', noLink: true, icon: ICON,
    message: 'O OpenCode pede permissão para continuar a tarefa:',
    detail: detail.slice(0, 1500),
    buttons: ['Negar', 'Permitir uma vez'], defaultId: 0, cancelId: 0
  });
  return response === 1 ? 'once' : 'reject';
}

// Painel de resultado do cérebro OpenCode local: aparece no orbe quando a tarefa termina, com a resposta e os arquivos alterados.
function mostrarPainelResultado(dados, semTimer = false) {
  if (!semTimer) ultimoResultadoOpenCode = dados;
  if (!orb || orb.isDestroyed() || !orb.isVisible()) return;
  if (pedidosImagem.size) return; // não derruba uma imagem sendo criada; o resultado segue no HUD
  if (navegadorAberto) toOrb('painel-fechar');
  toOrb('task-result', semTimer ? { ...dados, semTimer: true } : dados);
}

async function delegate(call, tarefaPronta) {
  if (call.name !== 'delegate' && !tarefaPronta) return live.reply(call, { error: 'Ferramenta desconhecida.' });
  const task = String(tarefaPronta || (call.args && call.args.task) || '').trim();
  if (!task) return live.reply(call, { error: 'Tarefa vazia.' });

  const controller = new AbortController();
  aborts.set(call.id, controller);
  running++;
  atualizarEsc();
  toOrb('working', true);
  log('delegate', task.slice(0, 200));
  let response;
  const info = {};
  let lidoDireto = false;
  let painelResultado = null; // painel de resultado (só no cérebro OpenCode local)
  try {
    // Pedido de imagem: o Gemini (Nano Banana) assume na hora e o painel abre antes de a imagem ficar pronta.
    // (o "ver tela" fica de fora: o texto de ajuda dele fala em "imagem", mas não é pedido para criar uma)
    const imagem = !tarefaPronta && ehPedidoDeImagem(task);
    if (imagem) ativarModoImagem();
    // Toda tarefa vai para o cérebro escolhido no menu (ChatGPT, conta Claude ou OpenCode local).
    const pedido = pedirAoCerebro(task, controller.signal, info);
    if (info.cerebro === 'gemini') pedidosImagem.add(controller);
    const result = await pedido;
    log('cérebro resposta', String(result).slice(0, 3000));
    if (info.cerebro === 'opencode') {
      painelResultado = { task: task.slice(0, 200), text: String(result).slice(0, 6000), files: Array.isArray(info.arquivos) ? info.arquivos : [] };
    }
    lidoDireto = lidosDireto.has(info.id);
    if (lidoDireto) {
      // A resposta já foi falada em voz alta, frase por frase, enquanto aparecia na página: o Gemini não repete.
      response = { status: 'concluida', resultado: String(result).slice(0, 6000), aviso: 'ATENÇÃO: o usuário JÁ OUVIU esta resposta completa em voz alta, enquanto ela aparecia. NÃO repita nada do resultado. Diga no máximo "Pronto." e fique em silêncio.' };
    } else {
      // Resposta explícita: o Gemini só deve falar o que estiver em "resultado".
      response = { status: 'concluida', resultado: String(result).slice(0, 6000), aviso: 'Esta é a resposta real e completa da tarefa. Entregue ao usuário só o que está em "resultado", sem acrescentar nada de cabeça.' };
    }
  } catch (err) {
    log('delegate erro', err.message);
    response = { status: 'erro', erro: err.message, aviso: 'A tarefa NÃO foi concluída. Conte o erro ao usuário e não invente nenhum resultado.' };
  }
  aborts.delete(call.id);
  pedidosImagem.delete(controller);
  if (info.id) lidosDireto.delete(info.id);
  if (lidoDireto) { calarGemini = Date.now() + 12000; log('resposta lida direto (Gemini fica em silêncio)'); }
  running--;
  atualizarEsc();
  toOrb('working', running > 0);
  if (painelResultado) mostrarPainelResultado(painelResultado);
  const resumo = response.resultado || response.erro;
  marcarFala = true; marcarAudio = true;
  log('resultado entregue ao Gemini');
  if (orphaned.delete(call.id)) {
    // O Gemini já tinha descartado esta chamada (o usuário o interrompeu). Entrego o resultado como mensagem nova.
    const entregue = call.epoch === live.epoch && live.sendText(`[Resultado da tarefa delegada] ${JSON.stringify(response)}`);
    if (!entregue) notify('Jarvis — tarefa finalizada', resumo);
  } else if (!live.reply(call, response)) notify('Jarvis — tarefa finalizada', resumo);
}

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('tempo esgotado')), ms))]);

function statusLabel() {
  if (live.status === 'connecting') return 'Conectando…';
  if (live.status === 'on') return `Em conversa (via ${live.via})${muted ? ' — mudo' : ''}${running ? ' — executando' : ''}`;
  return running ? 'Desconectado — executando tarefa' : 'Desconectado';
}

async function showMenu() {
  const choose = (key, value) => () => {
    store.set({ [key]: value });
    if (live.status !== 'off') { live.stop(); live.start(); }
  };
  const cerebroAtual = resolverCerebro(store.get('cerebro'));
  const voiceMode = store.get('voiceMode');
  // Com o OpenCode ativo, o menu também mostra a sessão e permite criar/escolher outra.
  let sessionItems = [];
  if (cerebroAtual === 'opencode') {
    let sessions = null;
    try {
      sessions = await withTimeout(opencode.connect({ allowStart: false }).then(() => opencode.listSessions()), 2000);
    } catch (err) { log('sessões', err.message); }
    const atual = store.get('sessionId');
    sessionItems = !sessions ? [{ label: 'OpenCode não encontrado', enabled: false }]
      : sessions.length === 0 ? [{ label: 'Nenhuma sessão no OpenCode', enabled: false }]
      : sessions.map((s) => ({
        label: s.title.slice(0, 60).replace(/&/g, '&&'), type: 'radio', checked: s.id === atual,
        click: () => { store.set({ sessionId: s.id }); log('opencode sessão escolhida', s.id); }
      }));
  }

  Menu.buildFromTemplate([
    { label: `${live.status === 'on' ? '🟢' : live.status === 'connecting' ? '🟡' : '⚪'} Status: ${statusLabel()}`, enabled: false },
    { type: 'separator' },
    { label: live.status === 'off' ? '🎙️ Iniciar conversa' : '⏹️ Encerrar conversa', click: toggleConversation },
    { label: '🔇 Silenciar microfone', type: 'checkbox', checked: muted, enabled: live.status !== 'off', click: (i) => setMuted(i.checked) },
    ...(running ? [{ label: '🛑 Cancelar tarefa em execução (Esc)', click: interromperTudo }] : []),
    { type: 'separator' },
    { label: '🧠 Cérebro', submenu: [
      ...CEREBROS.map((c) => ({
        label: c.label, type: 'radio', checked: resolverCerebro(store.get('cerebro')) === c.id,
        click: () => { store.set({ cerebro: c.id, cerebroAnterior: '' }); toOrb('cerebro', c.id); }
      })),
      { type: 'separator' },
      { label: '🍌 Criar imagem (Nano Banana)', click: () => ativarModoImagem() },
      { type: 'separator' },
      { label: '🧹 Liberar RAM do cérebro atual', click: () => toOrb('cerebro-liberar') }
    ] },
    ...(cerebroAtual === 'opencode' ? [
      { label: '🆕 Nova sessão no OpenCode', click: () => cerebroOpencode.novaSessao().then((id) => {
        log('opencode nova sessão (menu)', id);
        notify('Jarvis', 'Nova sessão criada no OpenCode.');
      }, (e) => notify('Jarvis', e.message)) },
      { label: '🗂️ Sessões do OpenCode', submenu: sessionItems }
    ] : []),
    { type: 'separator' },
    { label: '🔮 Tamanho do orbe', submenu: ORB_SIZES.map((o) => ({
      label: o.label, type: 'radio', checked: (Number(store.get('orbSize')) || 5) === o.value, click: () => setOrbSize(o.value) })) },
    { label: '🗣️ Voz do Jarvis', submenu: [
      { label: `Estado: ${voiceMode === 'gemini' ? 'voz pronta do Gemini' : voiceMode === 'clonada' ? (voz && voz.ready ? 'voz clonada pronta' : 'voz clonada carregando…') : (voz && voz.ready ? 'API configurada' : 'API sem chave ou indisponível')}`, enabled: false },
      { type: 'separator' },
      ...[['gemini', 'Voz pronta do Gemini'], ['clonada', 'Voz clonada (neste computador)'], ['fish', 'Fish Audio'], ['elevenlabs', 'ElevenLabs']].map(([value, label]) => ({
        label, type: 'radio', checked: voiceMode === value,
        click: () => setVoiceMode(value)
      })),
      { type: 'separator' },
      { label: '🔑 Configurar APIs de Voz…', click: openSettings }
    ] },
    { label: '🎵 Voz do Gemini', submenu: VOICES.map((v) => ({ label: `${v.label} - ${v.tone}`, type: 'radio', checked: store.get('voiceName') === v.id, click: choose('voiceName', v.id) })) },
    { label: '🚀 Iniciar com o Windows', type: 'checkbox', checked: store.get('startWithWindows'),
      click: (i) => { store.set({ startWithWindows: i.checked }); applyLoginItem(); } },
    { label: '📌 Sempre no topo', type: 'checkbox', checked: store.get('alwaysOnTop'),
      click: (i) => { store.set({ alwaysOnTop: i.checked }); applyOnTop(); } },
    { label: '🖥️ Desktop Commander — mostrar console (diagnóstico)', click: dc.abrirDiagnostico },
    { type: 'separator' },
    { label: '🎭 Personalidade…', click: openSettings },
    { label: '⚙️ Configurações…', click: openSettings },
    { label: '👁️ Ocultar orbe (Ctrl+Shift+J)', click: toggleOrb },
    { label: '🚪 Sair', click: () => app.quit() }
  ]).popup({ window: orb });
}

function registerIpc() {
  // Só aceita mensagens vindas das próprias janelas.
  const from = (win, e) => win && !win.isDestroyed() && e.sender === win.webContents;
  const onOrb = (channel, fn) => ipcMain.on(channel, (e, arg) => { if (from(orb, e)) fn(arg); });

  onOrb('orb:interactive', (on) => { orb.setIgnoreMouseEvents(!on, { forward: true }); });
  onOrb('orb:toggle', toggleConversation);
  onOrb('orb:menu', () => showMenu().catch((e) => log('menu', e.stack)));
  onOrb('voice:audio', (data) => { if (!muted && typeof data === 'string') live.sendAudio(data); });
  onOrb('voice:mic-error', (message) => { live.stop(); notify('Jarvis — microfone', message); });
  onOrb('navegador:estado', (aberto) => navegadorEstado(aberto));
  onOrb('gravador:acao', (acao) => { if (acao === 'atalho') gravacoes.iniciarGravacao(); else gravacoes.abrirPasta(); });
  // Nano Banana: o Google bloqueia o login dentro do app, então o Gemini abre no Google Chrome de verdade (só abre o site; o Jarvis não controla a página).
  function abrirNoChrome(url) {
    const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
    const bases = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
    const chrome = bases.map((b) => path.join(b, 'Google', 'Chrome', 'Application', 'chrome.exe')).find((p) => fs.existsSync(p));
    if (chrome) {
      try { spawn(chrome, [url], { detached: true, stdio: 'ignore' }).unref(); log('Nano Banana aberto no Chrome'); return; } catch (e) { log('chrome', e.message); }
    }
    shell.openExternal(url);
  }
  onOrb('nanobanana:abrir', () => abrirNoChrome('https://gemini.google.com/app?hl=pt-BR'));
  // Troca de cérebro pedida pela tela; escolher o Gemini liga o modo imagem (cérebro do momento) e abre o painel.
  onOrb('cerebro:escolher', (id) => {
    if (typeof id !== 'string' || !CEREBROS.some((c) => c.id === id)) return;
    if (id === 'gemini') { ativarModoImagem(); return; }
    store.set({ cerebro: id, cerebroAnterior: '' });
    toOrb('cerebro', id);
  });
  onOrb('cerebro:liberar', () => toOrb('cerebro-liberar'));
  onOrb('resultado:estado', (aberto) => resultadoEstado(aberto));
  // Só enquanto o painel de resultado está aberto; só endereços http/https viram link.
  onOrb('resultado:link', (url) => {
    if (!resultadoAberto || typeof url !== 'string') return;
    try {
      const u = new URL(url);
      if (u.protocol === 'http:' || u.protocol === 'https:') shell.openExternal(u.href);
    } catch { /* endereço inválido: ignora */ }
  });
  onOrb('resultado:copiar', (texto) => { if (resultadoAberto && typeof texto === 'string') clipboard.writeText(texto); });
  onOrb('cerebro:resultado', (payload) => {
    if (!payload || typeof payload.id !== 'string') return;
    if (typeof payload.diag === 'string' && payload.diag) log('resposta-encontrada', payload.diag.slice(0, 4000));
    const waiter = cerebroWaiters.get(payload.id);
    if (!waiter) return;
    cerebroWaiters.delete(payload.id);
    clearTimeout(waiter.timer);
    if (payload.error) waiter.reject(new Error(String(payload.error).slice(0, 1000)));
    else waiter.resolve(String(payload.text || ''));
  });
  // Frases da resposta do cérebro (ChatGPT/Claude), vindas da página enquanto ela ainda escreve: falo na hora, sem esperar o Gemini.
  onOrb('cerebro:trecho', (payload) => {
    if (!payload || typeof payload.id !== 'string' || typeof payload.texto !== 'string') return;
    if (!cerebroWaiters.has(payload.id)) return; // pedido já cancelado ou terminado
    const texto = payload.texto.replace(/\s+$/, '') + '\n';
    if (voz && voz.falarDireto(texto)) {
      if (!lidosDireto.has(payload.id)) log('lendo a resposta direto, sem esperar o Gemini');
      lidosDireto.add(payload.id);
    } else lidosDireto.delete(payload.id); // voz clonada não está pronta: o Gemini lê no caminho normal
  });
  onOrb('tela:ver', () => verTela('painel').catch((e) => log('ver_tela', e.stack)));
  onOrb('mic:alternar', () => {
    if (live.status === 'off') return;
    if (!muted) { micOpen = false; toOrb('mic-open', false); }
    setMuted(!muted);
  });
  onOrb('mic:aberto', toggleMicOpen);
  onOrb('mic:segurar', (ativo) => { if (live.status !== 'off') setPttActive(ativo); });   // apertar para falar: segurando = aberto, soltou = fechado
  onOrb('tarefa:cancelar', () => { if (running > 0) cancelarTarefas(); });
  onOrb('voz:interromper', interromperTudo);
  ipcMain.handle('orb:config', (e) => from(orb, e)
    ? { micDeviceId: store.get('micDeviceId'), orbSize: Number(store.get('orbSize')) || 5, status: live.status, muted, working: running > 0, cerebro: resolverCerebro(store.get('cerebro')), cerebros: CEREBROS } : null);
  // Clique no painel do cérebro no HUD com o OpenCode ativo: reabre o painel de resultado da última tarefa.
  ipcMain.handle('resultado:abrir', (e) => {
    if (!from(orb, e)) return false;
    if (resolverCerebro(store.get('cerebro')) !== 'opencode' || !ultimoResultadoOpenCode) return false;
    mostrarPainelResultado(ultimoResultadoOpenCode, true);
    return true;
  });

  ipcMain.handle('settings:get', (e) => from(settingsWin, e) ? { ...store.publicView(), file: store.file, voices: VOICES, personalidadePadrao: PERSONALIDADE_PADRAO } : null);
  ipcMain.handle('settings:save', (e, patch) => {
    if (!from(settingsWin, e) || !patch) return false;
    const clean = {};
    for (const key of ['voiceServer', 'voiceName', 'model', 'serverUrl', 'workdir', 'micDeviceId', 'serverPassword', 'googleApiKey', 'fishApiKey', 'fishVoiceId', 'elevenLabsApiKey', 'elevenLabsVoiceId']) {
      if (typeof patch[key] === 'string') clean[key] = patch[key].trim();
    }
    // Personalidade: texto livre; igual ao padrão ou vazio = guarda vazio (usa o padrão).
    if (typeof patch.personalidade === 'string') {
      const texto = patch.personalidade.trim().slice(0, 8000);
      clean.personalidade = texto === PERSONALIDADE_PADRAO ? '' : texto;
    }
    for (const key of ['alwaysOnTop', 'startWithWindows']) if (typeof patch[key] === 'boolean') clean[key] = patch[key];
    if (['gemini', 'clonada', 'fish', 'elevenlabs'].includes(patch.voiceMode)) clean.voiceMode = patch.voiceMode;
    if (clean.serverUrl && !/^https?:\/\//i.test(clean.serverUrl)) clean.serverUrl = 'http://' + clean.serverUrl;
    const orbSize = Number(patch.orbSize);
    if (ORB_SIZES.some((o) => o.value === orbSize)) clean.orbSize = orbSize;
    // Outra pasta de trabalho ou outro servidor pedem uma sessão nova.
    if ((clean.workdir !== undefined && clean.workdir !== store.get('workdir'))
      || ('serverUrl' in clean && clean.serverUrl !== store.get('serverUrl'))) clean.sessionId = '';
    store.set(clean);
    if ('voiceMode' in clean || 'fishApiKey' in clean || 'fishVoiceId' in clean || 'elevenLabsApiKey' in clean || 'elevenLabsVoiceId' in clean) configurarVoz();
    if (clean.orbSize) toOrb('orb-size', clean.orbSize);
    opencode.server = null;
    applyOnTop();
    applyLoginItem();
    live.stop();
    toOrb('config', { micDeviceId: store.get('micDeviceId') });
    return true;
  });
  ipcMain.handle('settings:test-voice', async (e, text) => {
    if (!from(settingsWin, e)) return null;
    if (!voz || typeof voz.preview !== 'function') return { ok: false, message: 'Selecione Fish Audio ou ElevenLabs em Provedor de voz.' };
    try {
      const audio = await voz.preview(String(text || 'Olá! Esta é uma demonstração da voz do Jarvis.'));
      return { ok: true, audio: audio.toString('base64') };
    } catch (err) { return { ok: false, message: err.message }; }
  });
  ipcMain.handle('settings:test', async (e) => {
    if (!from(settingsWin, e)) return null;
    try {
      const server = await opencode.connect();
      const sessions = await opencode.listSessions();
      return { ok: true, message: `OpenCode ${server.api === 2 ? '2' : '1'}.x em ${server.url} — ${sessions.length} sessões.` };
    } catch (err) { return { ok: false, message: err.message }; }
  });
  ipcMain.handle('settings:pick-folder', async (e) => {
    if (!from(settingsWin, e)) return '';
    const r = await dialog.showOpenDialog(settingsWin, { properties: ['openDirectory'] });
    return r.canceled ? '' : r.filePaths[0];
  });
}

function wireVoice() {
  live.on('status', (s) => {
        atualizarEsc();
if (s.status === 'off') {
      micOpen = false;
      pttActive = false;
      muted = true;
      toOrb('mic-open', false);
      toOrb('mute', true);
      if (voz) voz.stop();
    }
    if (s.status === 'off') dc.parar();
    toOrb('status', s);
  });
  // Com a voz clonada pronta, o áudio do Gemini é descartado e o texto da resposta vai para o servidor local.
  live.on('audio', (data) => {
    if (ignorarSaidaVoz || Date.now() < calarGemini) return; // saída interrompida ou resposta já lida direto
    if (marcarAudio && !(voz && voz.useForTurn())) { marcarAudio = false; log('primeiro áudio (voz do Gemini)'); }
    if (!(voz && voz.useForTurn())) toOrb('audio', data);
  });
  live.on('said', (text) => {
    if (marcarFala) { marcarFala = false; log('Gemini começou a responder (texto)'); }
    if (ignorarSaidaVoz || Date.now() < calarGemini) return; // saída interrompida ou resposta já lida direto
    if (voz) voz.feed(text);
  });
  live.on('interrupted', () => { ignorarSaidaVoz = false; calarGemini = 0; if (voz) voz.stop(); toOrb('interrupted'); });
  live.on('heard', () => { ignorarSaidaVoz = false; toOrb('heard'); });
  live.on('turnComplete', () => { if (voz) voz.endTurn(); calarGemini = 0; toOrb('turn-complete'); });
  live.on('toolCall', (call) => {
    const run = call.name === 'ver_tela' ? verTelaFerramenta(call) : delegate(call);
    run.catch((e) => log(call.name, e.stack));
  });
  // Interromper a fala não derruba o trabalho em andamento; para cancelar existe o item no menu.
  live.on('toolCancel', (ids) => {
    const emAndamento = ids.filter((id) => aborts.has(id));
    emAndamento.forEach((id) => orphaned.add(id));
    // Sem este aviso o Gemini fica sem resposta da ferramenta e tende a inventar uma.
    if (emAndamento.length) live.sendText('[Aviso do sistema] A tarefa delegada continua em execução e o resultado AINDA NÃO chegou. Não adivinhe nem invente nada; se o usuário perguntar, diga só que ainda está executando. O resultado virá em uma mensagem que começa com "[Resultado da tarefa delegada]".');
  });
  live.on('failure', (message) => {
    log('voz', message);
    toOrb('failure', message);
    notify('Jarvis — voz', message);
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => orb && showOrb());
  app.whenReady().then(() => {
    try { require('os').setPriority(0, require('os').constants.priority.PRIORITY_ABOVE_NORMAL); } catch {}
    iniciarPainelServer();
    protocol.handle('app', async (req) => {
      try {
        let rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '');
        // app://jarvis/assets/... vem da pasta assets (fora de renderer), ex.: modelo 3D do rosto.
        const dePastaAssets = rel.startsWith('assets/');
        if (dePastaAssets) rel = rel.slice('assets/'.length);
        const base = dePastaAssets ? path.join(ROOT, '..', 'assets') : path.join(ROOT, 'renderer');
        const file = path.join(base, rel);
        if (!file.startsWith(base + path.sep)) return new Response('', { status: 403 });
        if (!fs.existsSync(file)) return new Response('', { status: 404 });
        return await net.fetch(pathToFileURL(file).toString());
      } catch {
        return new Response('', { status: 500 });
      }
    });
    const ours = (url) => String(url).startsWith('app://jarvis');
    session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(permission === 'media' && ours(wc.getURL())));
    session.defaultSession.setPermissionCheckHandler((wc, permission, origin) => permission === 'media' && ours(origin));
    // claude.ai e o login do Google recusam navegadores que se apresentam como "Electron": usa um User-Agent de Chrome comum.
    const uaChrome = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;
    for (const c of CEREBROS) {
      if (!c.particao) continue;
      try { session.fromPartition(c.particao).setUserAgent(uaChrome); } catch (err) { log('user-agent', c.particao, err.message); }
    }

    store = createStore(path.join(app.getPath('userData'), 'settings.json'), safeStorage);
    restaurarCerebroImagem();
    opencode = new OpenCode(() => ({ url: store.get('serverUrl'), password: store.get('serverPassword') }));
    cerebroOpencode = criarCerebroOpenCode({ opencode, store, askPermission, log });
    live = new LiveSession({ opencode, settings: store });
    configurarVoz();
    wireVoice();
    registerIpc();
    createOrb();

    tray = new Tray(ICON);
    tray.setToolTip('Jarvis Híbrido');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: '👁️ Mostrar/ocultar orbe', click: toggleOrb },
      { label: '🖥️ Desktop Commander — mostrar console', click: dc.abrirDiagnostico },
      { label: '⚙️ Configurações…', click: openSettings },
      { label: '🚪 Sair', click: () => app.quit() }
    ]));
    tray.on('click', showOrb);
    globalShortcut.register('CommandOrControl+Shift+J', toggleOrb);
    globalShortcut.register('CommandOrControl+Alt+S', () => verTela('atalho').catch((e) => log('ver_tela', e.stack)));
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    if (teclasMic) teclasMic.parar();
    vigia.encerrar();
    fundo.parar();
    dc.parar(true);
    if (live) live.stop();
    if (voz) voz.shutdown();
    if (opencode) opencode.dispose();
    pararPainelServer();
  });
}

