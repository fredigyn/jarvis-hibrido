'use strict';

// Segurança dos pedidos: tudo que sai do Jarvis para um cérebro web passa por aqui antes de ser enviado.

const LIMITE_PEDIDO = 12000;
const MARCA_REMOVIDO = '[DADO SENSÍVEL REMOVIDO]';

const PADROES_SENSIVEIS = [
  /(api[_ -]?key|token|secret|password|senha|authorization)\s*[:=]\s*[^\s,;]+/gi,
  /-----BEGIN [^-]+ PRIVATE KEY-----[\s\S]*?-----END [^-]+ PRIVATE KEY-----/gi,
  /(?:sk|pk)-[A-Za-z0-9_-]{16,}/g
];

// Corta o texto no tamanho máximo e troca chaves, senhas e tokens por uma marca.
function limparPedido(texto) {
  let s = String(texto).slice(0, LIMITE_PEDIDO);
  for (const p of PADROES_SENSIVEIS) s = s.replace(p, MARCA_REMOVIDO);
  return s;
}

module.exports = { limparPedido, LIMITE_PEDIDO, MARCA_REMOVIDO };
