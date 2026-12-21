'use strict';

// Habilidade "Ver tela": o Electron tira a foto, salva na pasta de prints e o CÉREBRO escolhido é quem olha.
// O Gemini não recebe a imagem (assim ele não opina sobre a tela; só lê a resposta do cérebro).
// Disparos: botão redondo abaixo do reator, tecla Tab (com o Jarvis em foco), Ctrl+Alt+S ou o pedido por voz (ferramenta ver_tela).

const os = require('os');
const fs = require('fs');
const path = require('path');
const { app, screen, desktopCapturer } = require('electron');

const PEDIDO_PADRAO = 'Diga em poucas frases o que está na tela e avise se houver algum erro ou alerta.';

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
// Excluir a janela do Jarvis da foto só é seguro no Windows 10 2004 (build 19041) ou mais novo; antes disso ela sairia preta.
const podeEsconderOrbe = process.platform === 'win32' && (parseInt(os.release().split('.')[2], 10) || 0) >= 19041;

async function capturarTela() {
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const escala = Math.min(1, 1600 / display.size.width);
  const thumbnailSize = { width: Math.round(display.size.width * escala), height: Math.round(display.size.height * escala) };
  const fontes = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize });
  const fonte = fontes.find((s) => String(s.display_id) === String(display.id)) || fontes[0];
  if (!fonte || fonte.thumbnail.isEmpty()) throw new Error('Não consegui capturar a tela.');
  return fonte.thumbnail.toJPEG(85);
}

function salvarPrint(jpg) {
  const pasta = path.join(app.getPath('pictures'), 'Screenshots');
  fs.mkdirSync(pasta, { recursive: true });
  const d = new Date();
  const n = (v, t = 2) => String(v).padStart(t, '0');
  const nome = `Jarvis tela ${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}${n(d.getMinutes())}${n(d.getSeconds())}-${n(d.getMilliseconds(), 3)}.jpg`;
  const arquivo = path.join(pasta, nome);
  fs.writeFileSync(arquivo, jpg);
  return arquivo;
}

// Texto de ajuda que vai ao cérebro antes do pedido do usuário.
function montarTarefa(arquivo, pedido) {
  return [
    `Contexto: o usuário pediu para você ver a tela dele. Use o Desktop Commander (computador "${os.hostname()}") e abra esta imagem: ${arquivo}`,
    'Olhe a imagem antes de responder. Se não conseguir abrir ou enxergar, diga isso e não adivinhe.',
    'Responda em português, de forma curta e objetiva, sem falar o caminho do arquivo nem os passos que você fez.',
    '',
    `Pedido do usuário: ${String(pedido || '').trim() || PEDIDO_PADRAO}`
  ].join('\n');
}

// getOrb/getLive são funções porque a janela e a sessão só existem depois que o app abre.
function criarCapturaTela({ getOrb, getLive, toOrb, notify, log, enviarAoCerebro }) {
  let capturando = false;

  async function fotografar(origem) {
    const orb = getOrb();
    if (getLive().status !== 'on') {
      notify('Jarvis — ver tela', 'Inicie a conversa (duplo clique no orbe) para eu poder olhar a tela.');
      return { ok: false, error: 'A conversa por voz não está ativa.' };
    }
    if (capturando) return { ok: false, error: 'Já estou olhando a tela.' };
    capturando = true;
    toOrb('tela-inicio');
    let erro = '';
    let arquivo = '';
    try {
      // Durante a foto o próprio orbe fica fora da imagem; o efeito dura uma fração de segundo.
      if (podeEsconderOrbe) { orb.setContentProtection(true); await pausa(120); }
      arquivo = salvarPrint(await capturarTela());
      log('ver_tela', origem, arquivo);
    } catch (err) {
      erro = err.message || 'Falha ao capturar a tela.';
      log('ver_tela erro', erro);
    } finally {
      if (podeEsconderOrbe) { try { orb.setContentProtection(false); } catch {} }
      capturando = false;
    }
    toOrb('tela-fim', { ok: !erro, error: erro });
    return erro ? { ok: false, error: erro } : { ok: true, arquivo };
  }

  // Botão, Tab e Ctrl+Alt+S: tira a foto e manda ao cérebro com o pedido padrão.
  async function verTela(origem) {
    const r = await fotografar(origem);
    if (!r.ok) return r;
    const live = getLive();
    const call = { id: `tela-${Date.now()}`, name: 'ver_tela', epoch: live.epoch, link: live.link };
    await enviarAoCerebro(call, montarTarefa(r.arquivo, ''), true);
    return r;
  }

  // Pedido por voz: a resposta da ferramenta é o que o cérebro disser sobre o print.
  async function verTelaFerramenta(call) {
    const r = await fotografar('voz');
    if (!r.ok) return getLive().reply(call, { error: r.error });
    return enviarAoCerebro(call, montarTarefa(r.arquivo, call.args && call.args.pedido), false);
  }

  return { verTela, verTelaFerramenta };
}

module.exports = { criarCapturaTela, montarTarefa };
