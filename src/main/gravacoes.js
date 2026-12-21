'use strict';

// Gravador de tela: o Windows grava com Win+Shift+R (Ferramenta de Captura) e salva os vídeos numa pasta.
// Este módulo faz duas coisas: dispara esse atalho (ícone do cartão) e abre a pasta dos vídeos (resto do cartão).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const PASTA_PADRAO = path.join(os.homedir(), 'Videos', 'Gravações de Tela');
const SCRIPT_ATALHO = path.join(__dirname, 'atalho-gravacao.ps1');

// Pasta pedida primeiro; depois as pastas de Vídeos do Windows (português e inglês), caso o usuário tenha mudado o local.
function candidatas(pastaVideos) {
  const lista = [PASTA_PADRAO];
  if (pastaVideos) lista.push(path.join(pastaVideos, 'Gravações de Tela'), path.join(pastaVideos, 'Screen Recordings'));
  return [...new Set(lista)];
}

function escolherPasta(lista, existe = fs.existsSync) {
  return lista.find((p) => existe(p)) || lista[0];
}

// pastaVideos: função que devolve a pasta Vídeos do usuário (app.getPath('videos')).
// fsx, spawnFn e plataforma só existem para os testes poderem trocar as peças reais.
function criarGravacoes({ shell, pastaVideos, log, notify, fsx = fs, spawnFn = spawn, plataforma = process.platform }) {
  async function abrirPasta() {
    let videos = '';
    try { videos = pastaVideos(); } catch { /* sem pasta Vídeos: usa só o caminho padrão */ }
    const pasta = escolherPasta(candidatas(videos), (p) => fsx.existsSync(p));
    try {
      if (!fsx.existsSync(pasta)) fsx.mkdirSync(pasta, { recursive: true });
      const erro = await shell.openPath(pasta);
      if (erro) throw new Error(erro);
      log('gravador de tela: pasta aberta', pasta);
      return { ok: true, pasta };
    } catch (err) {
      log('gravador de tela erro', err.message);
      notify('Jarvis - gravador de tela', 'Não consegui abrir a pasta das gravações: ' + err.message);
      return { ok: false, pasta, error: err.message };
    }
  }

  // Aperta Win+Shift+R como se fosse o teclado. Quem grava é o Windows; o Jarvis só aperta as teclas.
  function iniciarGravacao() {
    if (plataforma !== 'win32') {
      notify('Jarvis - gravador de tela', 'O atalho de gravação só existe no Windows.');
      return { ok: false, error: 'só no Windows' };
    }
    try {
      const p = spawnFn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT_ATALHO], { windowsHide: true, stdio: 'ignore' });
      p.on('error', (err) => {
        log('gravador de tela erro', err.message);
        notify('Jarvis - gravador de tela', 'Não consegui enviar o atalho Win+Shift+R: ' + err.message);
      });
      if (typeof p.unref === 'function') p.unref();
      log('gravador de tela: atalho Win+Shift+R enviado');
      return { ok: true };
    } catch (err) {
      log('gravador de tela erro', err.message);
      notify('Jarvis - gravador de tela', 'Não consegui enviar o atalho Win+Shift+R: ' + err.message);
      return { ok: false, error: err.message };
    }
  }

  return { abrirPasta, iniciarGravacao };
}

module.exports = { criarGravacoes, escolherPasta, candidatas, PASTA_PADRAO, SCRIPT_ATALHO };
