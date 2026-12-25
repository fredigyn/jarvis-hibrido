'use strict';
// Testes sem Electron: sobe um OpenCode e um Gemini Live falsos e exercita o processo principal.
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { OpenCode, candidates } = require('../src/main/opencode');
const { LiveSession, resolveEndpoint, findGoogleKey } = require('../src/main/gemini');
const { createStore } = require('../src/main/settings');
const { VozApi } = require('../src/main/voz-api');

const wait = async (check, label, ms = 5000) => {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('tempo esgotado: ' + label);
    await new Promise((r) => setTimeout(r, 20));
  }
};

function frame(text) {
  const data = Buffer.from(text);
  const head = data.length < 126 ? Buffer.from([0x82, data.length])
    : Buffer.from([0x82, 126, data.length >> 8, data.length & 255]);
  return Buffer.concat([head, data]);
}

function readFrames(socket, onText) {
  let buf = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const opcode = buf[0] & 15;
      let len = buf[1] & 127, at = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); at = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); at = 10; }
      if (buf.length < at + 4 + len) return;
      const mask = buf.subarray(at, at + 4);
      const data = Buffer.from(buf.subarray(at + 4, at + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
      buf = buf.subarray(at + 4 + len);
      if (opcode === 1) onText(data.toString());
      if (opcode === 8) socket.end(Buffer.from([0x88, 0]));
    }
  });
}

async function main() {
  const seen = { setup: null, tool: null, audio: 0, voiceBody: null, tokenQuery: '' };
  const RESULTADO_TESTE = 'Ha 3 arquivos.';
  let sockets = [];

  const server = http.createServer((req, res) => {
    const auth = 'Basic ' + Buffer.from('opencode:segredo').toString('base64');
    if (req.headers.authorization !== auth) { res.writeHead(401); return res.end('{}'); }
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const url = req.url.split('?')[0];
      const send = (value, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(value === undefined ? '' : JSON.stringify(value)); };
      const json = body ? JSON.parse(body) : null;
      if (url === '/api/info') return send({ version: '2.0.0' });
      if (url === '/api/session' && req.method === 'GET') return send({ data: [{ id: 'ses_1', title: 'Antiga', time: { updated: 1 } }] });
      if (url === '/api/experimental/voice/session') {
        seen.voiceBody = json;
        return send({ transport: { type: 'websocket', url: `ws://127.0.0.1:${server.address().port}/live`, token: 'auth_tokens/abc', expiresAt: 0 } });
      }
      send({ error: 'nao existe' }, 404);
    });
  });

  server.on('upgrade', (req, socket) => {
    seen.tokenQuery = req.url;
    const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    sockets.push(socket);
    socket.on('error', () => {});
    const push = (obj) => socket.write(frame(JSON.stringify(obj)));
    readFrames(socket, (text) => {
      const msg = JSON.parse(text);
      if (msg.setup) {
        seen.setup = msg.setup;
        push({ setupComplete: {} });
        push({ sessionResumptionUpdate: { resumable: true, newHandle: 'h1' } });
        push({ serverContent: { modelTurn: { parts: [{ inlineData: { data: 'AAAA' } }] } } });
        push({ toolCall: { functionCalls: [{ id: 'c1', name: 'delegate', args: { task: 'liste os arquivos' } }] } });
      }
      if (msg.realtimeInput && msg.realtimeInput.audio) seen.audio++;
      if (msg.toolResponse) seen.tool = msg.toolResponse.functionResponses[0];
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-'));

  // Descoberta pelo service.json do OpenCode 2
  const state = path.join(tmp, '.local', 'state', 'opencode');
  fs.mkdirSync(state, { recursive: true });
  fs.writeFileSync(path.join(state, 'service.json'), JSON.stringify({ url, password: 'segredo' }));
  assert.deepStrictEqual(candidates(null, {}, tmp)[0], { url, password: 'segredo' });
  console.log('ok  descoberta do servidor');

  // Configurações: segredo cifrado e fora da visão pública
  const fake = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from([...s].reverse().join('')), decryptString: (b) => [...b.toString()].reverse().join('') };
  const store = createStore(path.join(tmp, 'settings.json'), fake);
  store.set({ googleApiKey: 'CHAVE123', fishApiKey: 'FISH-SECRET', elevenLabsApiKey: 'ELEVEN-SECRET', intruso: 1 });
  assert.strictEqual(store.get('googleApiKey'), 'CHAVE123');
  assert.strictEqual(store.get('fishApiKey'), 'FISH-SECRET');
  assert.strictEqual(store.get('elevenLabsApiKey'), 'ELEVEN-SECRET');
  const settingsDisk = fs.readFileSync(store.file, 'utf8');
  assert(!settingsDisk.includes('CHAVE123') && !settingsDisk.includes('FISH-SECRET') && !settingsDisk.includes('ELEVEN-SECRET'));
  const publicSettings = store.publicView();
  assert(!('googleApiKey' in publicSettings) && !('fishApiKey' in publicSettings) && !('elevenLabsApiKey' in publicSettings) && !('intruso' in publicSettings));
  assert(publicSettings.fishApiKeySet && publicSettings.elevenLabsApiKeySet);
  console.log('ok  configurações em JSON, segredo cifrado');

  // APIs de voz: seleciona o provedor correto e recebe PCM 24 kHz sem expor a chave.
  const fetchOriginal = global.fetch;
  let apiRequest;
  global.fetch = async (url, options) => {
    apiRequest = { url: String(url), options };
    return new Response(Buffer.from([1, 0, 2, 0, 3, 0, 4, 0]), { status: 200 });
  };
  const fishVoice = new VozApi({ getSettings: () => ({ voiceMode: 'fish', fishApiKey: 'FISH-SECRET', fishVoiceId: 'fish-voice' }), onAudio: () => {}, log: () => {} });
  fishVoice.setEnabled(true);
  assert.strictEqual(fishVoice.useForTurn(), true);
  const fishPcm = await fishVoice.preview('teste');
  assert.strictEqual(fishPcm.length, 8);
  assert.strictEqual(apiRequest.url, 'https://api.fish.audio/v1/tts');
  assert.strictEqual(apiRequest.options.headers.Authorization, 'Bearer FISH-SECRET');
  assert.strictEqual(JSON.parse(apiRequest.options.body).reference_id, 'fish-voice');
  const elevenVoice = new VozApi({ getSettings: () => ({ voiceMode: 'elevenlabs', elevenLabsApiKey: 'ELEVEN-SECRET', elevenLabsVoiceId: 'eleven-voice' }), onAudio: () => {}, log: () => {} });
  elevenVoice.setEnabled(true);
  await elevenVoice.preview('teste');
  assert(apiRequest.url.includes('/text-to-speech/eleven-voice/stream?output_format=pcm_24000'));
  assert.strictEqual(apiRequest.options.headers['xi-api-key'], 'ELEVEN-SECRET');
  global.fetch = fetchOriginal;
  console.log('ok  Fish Audio e ElevenLabs em PCM 24 kHz');

  const data = path.join(tmp, '.local', 'share', 'opencode');
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(data, 'auth.json'), JSON.stringify({ google: { type: 'api', key: 'DO-OPENCODE' } }));
  assert.strictEqual(findGoogleKey('', {}, tmp), 'DO-OPENCODE');
  console.log('ok  chave do Google lida do auth.json');

  const opencode = new OpenCode(() => ({ url, password: 'segredo' }));
  assert.strictEqual((await opencode.listSessions())[0].title, 'Antiga');
  console.log('ok  listar sessões');

  const live = new LiveSession({ opencode, settings: store, resolve: resolveEndpoint });
  let result, audio;
  live.on('audio', (a) => (audio = a));
  live.on('toolCall', async (call) => {
    if (result) return;
    result = RESULTADO_TESTE;
    live.reply(call, { result });
  });
  await live.start();
  await wait(() => seen.tool, 'resposta da ferramenta');
  assert(seen.tokenQuery.includes('access_token=auth_tokens%2Fabc'));
  assert.strictEqual(seen.voiceBody.model, 'gemini-4-live');
  assert.strictEqual(seen.setup.model, 'models/gemini-4-live');
  assert.strictEqual(seen.setup.tools[0].functionDeclarations[0].name, 'delegate');
  assert.strictEqual(seen.tool.response.result, RESULTADO_TESTE);
  assert.strictEqual(seen.tool.scheduling, 'WHEN_IDLE');
  assert.strictEqual(audio, 'AAAA');
  console.log('ok  voz pelo OpenCode + delegate');

  live.sendAudio('AAAA');
  await wait(() => seen.audio === 1, 'áudio enviado');
  seen.setup = null;
  sockets[0].end(Buffer.from([0x88, 0]));
  await wait(() => seen.setup && live.status === 'on', 'reconexão');
  assert.strictEqual(seen.setup.sessionResumption.handle, 'h1');
  console.log('ok  áudio enviado e retomada após queda');

  live.stop();
  assert.strictEqual(live.status, 'off');
  sockets.forEach((s) => s.destroy());
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('\nTodos os testes passaram.');
}

main().then(() => process.exit(0), (err) => { console.error(err); process.exit(1); });
