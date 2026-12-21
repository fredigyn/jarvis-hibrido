'use strict';
// Teste da voz clonada com um servidor de mentira (não precisa de GPU nem do XTTS).
const http = require('http');
const assert = require('assert');
const { VozClonada, limpar } = require('../src/main/voz-clonada');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const pedidos = [];
  let pronto = true;
  const server = http.createServer((req, res) => {
    if (req.url === '/saude') { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ pronto })); }
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', async () => {
      pedidos.push(JSON.parse(body).texto);
      res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
      for (let i = 0; i < 3; i++) { res.write(Buffer.alloc(3200 + (i === 2 ? 1 : 0))); await wait(10); } // total ímpar de propósito
      res.end();
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  // limpar()
  assert.strictEqual(limpar('Olá **mundo** 😀 veja https://x.com {pause} ok'), 'Olá mundo veja ok');

  // 1) fala frase por frase, em ordem, com áudio de tamanho par
  let bytes = 0;
  const v = new VozClonada({ base, semServidor: true, onAudio: (b64) => { const n = Buffer.from(b64, 'base64').length; assert.strictEqual(n % 2, 0); bytes += n; } });
  v.setEnabled(true);
  await wait(300);
  assert.ok(v.ready, 'servidor devia estar pronto');
  assert.strictEqual(v.useForTurn(), true);
  v.feed('Olá, tudo bem? Estou aqui ');
  v.feed('para ajudar você hoje. E mais');
  v.feed(' uma frase final');
  v.endTurn();
  await wait(600);
  assert.deepStrictEqual(pedidos, ['Olá, tudo bem?', 'Estou aqui para ajudar você hoje.', 'E mais uma frase final']);
  assert.strictEqual(bytes, 3 * 9600);

  // 2) texto acumulado (em vez de só o pedaço novo) não duplica
  pedidos.length = 0;
  v.feed('Primeira frase completa aqui. ');
  v.feed('Primeira frase completa aqui. Segunda frase completa aqui. ');
  v.endTurn();
  await wait(500);
  assert.deepStrictEqual(pedidos, ['Primeira frase completa aqui.', 'Segunda frase completa aqui.']);

  // 3) interrupção corta a fila
  pedidos.length = 0; bytes = 0;
  v.feed('Frase um bem comprida para testar. Frase dois bem comprida para testar. Frase três. ');
  v.stop();
  await wait(400);
  assert.ok(pedidos.length <= 1, 'depois do stop não devia pedir as outras frases');

  // 4) servidor não pronto: a resposta fica com o Gemini
  pronto = false;
  await wait(4500); // duas checagens falhas seguidas
  assert.strictEqual(v.ready, false);
  assert.strictEqual(v.useForTurn(), false);
  v.endTurn();

  // 5) sem folga tocando, texto longo com vírgula já corta a partir de 55 chars
  pronto = true;
  await wait(2200);
  pedidos.length = 0;
  v.feed('Esta primeira parte já passa de cinquenta e cinco caracteres, e continua aqui ');
  await wait(300);
  assert.strictEqual(pedidos[0], 'Esta primeira parte já passa de cinquenta e cinco caracteres,');
  v.endTurn();
  await wait(400);

  v.shutdown();
  server.close();
  console.log('voz-clonada: tudo certo');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
