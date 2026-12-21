'use strict';
const assert = require('assert');
const { limparPedido, LIMITE_PEDIDO, MARCA_REMOVIDO } = require('../src/main/seguranca');

const testes = [];
const teste = (nome, fn) => testes.push([nome, fn]);

teste('texto comum passa sem mudar', () => {
  assert.strictEqual(limparPedido('Abra o Bloco de Notas e escreva: teste'), 'Abra o Bloco de Notas e escreva: teste');
});

teste('remove senha, token e chave de API', () => {
  const r = limparPedido('minha senha: abc123 e api_key=XYZ987 e token: qwerty');
  assert.ok(!/abc123|XYZ987|qwerty/.test(r), r);
  assert.ok(r.includes(MARCA_REMOVIDO));
});

teste('remove chave no formato sk-...', () => {
  const r = limparPedido('use sk-abcdefghijklmnop1234 agora');
  assert.ok(!r.includes('sk-abcdefghijklmnop1234'));
});

teste('remove chave privada inteira', () => {
  const r = limparPedido('x -----BEGIN RSA PRIVATE KEY-----\nAAAA\nBBBB\n-----END RSA PRIVATE KEY----- y');
  assert.ok(!r.includes('AAAA') && !r.includes('BBBB'));
});

teste('corta pedidos maiores que o limite', () => {
  assert.strictEqual(limparPedido('a'.repeat(LIMITE_PEDIDO + 500)).length, LIMITE_PEDIDO);
});

teste('aceita valores que não são texto', () => {
  assert.strictEqual(limparPedido(123), '123');
});

let falhas = 0;
for (const [nome, fn] of testes) {
  try { fn(); console.log('ok  ' + nome); } catch (e) { falhas++; console.log('ERRO ' + nome + ': ' + e.message); }
}
if (falhas) { console.log(`\n${falhas} teste(s) falharam.`); process.exit(1); }
console.log('\nTodos os testes passaram.');
