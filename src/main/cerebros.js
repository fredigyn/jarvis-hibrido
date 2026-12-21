'use strict';
// Lista única de cérebros disponíveis: contas web no navegador embutido e o OpenCode local.
// Cada conta web usa uma partição própria no disco ("persist:...") para manter o login salvo,
// mas só a conta ativa fica carregada na memória RAM por vez. O OpenCode roda direto no PC.
const CEREBROS = [
  {
    id: 'chatgpt',
    tipo: 'chatgpt',
    nome: 'ChatGPT',
    label: '🟢 1 · ChatGPT',
    tag: 'CÉREBRO · CHATGPT',
    particao: 'persist:jarvis-browser',
    inicio: 'https://chatgpt.com/'
  },
  {
    id: 'claude',
    tipo: 'claude',
    nome: 'Claude · Conta 1',
    label: '🟠 2 · Claude (conta 1)',
    tag: 'CÉREBRO · CLAUDE · CONTA 1',
    particao: 'persist:jarvis-claude',
    inicio: 'https://claude.ai/'
  },
  {
    id: 'claude-2',
    tipo: 'claude',
    nome: 'Claude · Conta 2',
    label: '🟠 3 · Claude (conta 2)',
    tag: 'CÉREBRO · CLAUDE · CONTA 2',
    particao: 'persist:jarvis-claude-2',
    inicio: 'https://claude.ai/'
  },
  {
    id: 'claude-3',
    tipo: 'claude',
    nome: 'Claude · Conta 3',
    label: '🟠 4 · Claude (conta 3)',
    tag: 'CÉREBRO · CLAUDE · CONTA 3',
    particao: 'persist:jarvis-claude-3',
    inicio: 'https://claude.ai/'
  },
  {
    id: 'claude-4',
    tipo: 'claude',
    nome: 'Claude · Conta 4',
    label: '🟠 5 · Claude (conta 4)',
    tag: 'CÉREBRO · CLAUDE · CONTA 4',
    particao: 'persist:jarvis-claude-4',
    inicio: 'https://claude.ai/'
  },
  {
    id: 'claude-5',
    tipo: 'claude',
    nome: 'Claude · Conta 5',
    label: '🟠 6 · Claude (conta 5)',
    tag: 'CÉREBRO · CLAUDE · CONTA 5',
    particao: 'persist:jarvis-claude-5',
    inicio: 'https://claude.ai/'
  },
  {
    id: 'opencode',
    tipo: 'opencode',
    nome: 'OpenCode (DeepSeek)',
    label: '⚡ 7 · OpenCode (DeepSeek)',
    tag: 'CÉREBRO · OPENCODE',
    local: true
  },
  {
    id: 'gemini',
    tipo: 'gemini',
    nome: 'Gemini · Nano Banana',
    label: '🍌 8 · Gemini (Nano Banana)',
    tag: 'CÉREBRO · GEMINI · NANO BANANA',
    particao: 'persist:jarvis-gemini',
    inicio: 'https://gemini.google.com/app?hl=pt-BR'
  }
];

const PADRAO = 'claude';

function resolverCerebro(id) {
  return CEREBROS.some((c) => c.id === id) ? id : PADRAO;
}

module.exports = { CEREBROS, resolverCerebro, PADRAO };
