'use strict';

function limpar(texto) {
  return String(texto || '')
    .replace(/<[^>]*>|\{[^}]*\}/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#>~|]+/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

class VozApi {
  constructor({ getSettings, onAudio, log = () => {} }) {
    this.getSettings = getSettings;
    this.onAudio = onAudio;
    this.log = log;
    this.enabled = false;
    this.ready = false;
    this.queue = [];
    this.running = false;
    this.pending = '';
    this.turnText = '';
    this.turnDecided = null;
    this.gen = 0;
    this.ctl = null;
  }

  config() {
    const s = this.getSettings();
    const provider = s.voiceMode;
    if (provider === 'fish') return s.fishApiKey && { provider, key: s.fishApiKey, voiceId: s.fishVoiceId };
    if (provider === 'elevenlabs') return s.elevenLabsApiKey && s.elevenLabsVoiceId
      && { provider, key: s.elevenLabsApiKey, voiceId: s.elevenLabsVoiceId };
    return null;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!this.enabled) this.stop();
    this.ready = !!this.config();
  }

  useForTurn() {
    if (this.turnDecided === null) this.turnDecided = this.enabled && !!this.config();
    return this.turnDecided;
  }

  feed(text) {
    if (!text || !this.useForTurn()) return;
    const before = this.turnText;
    this.turnText = before.length >= 12 && text.startsWith(before) ? text : before + text;
    this.pending += this.turnText.slice(before.length);
    this.drain(false);
  }

  drain(final) {
    let match;
    while ((match = /[.!?…]+["”')\]]*(?:\s+|\n+)|\n+/.exec(this.pending))) {
      const end = match.index + match[0].length;
      this.enqueue(this.pending.slice(0, end));
      this.pending = this.pending.slice(end);
    }
    if (final) {
      this.enqueue(this.pending);
      this.pending = '';
    } else if (this.pending.length >= 180) {
      const cut = this.pending.slice(90).search(/\s+/);
      if (cut >= 0) {
        const end = 90 + cut + 1;
        this.enqueue(this.pending.slice(0, end));
        this.pending = this.pending.slice(end);
      }
    }
  }

  enqueue(value) {
    const text = limpar(value);
    if (!/[\p{L}\p{N}]/u.test(text)) return;
    this.queue.push(text);
    this.run();
  }

  async run() {
    if (this.running) return;
    this.running = true;
    const gen = this.gen;
    while (this.queue.length && gen === this.gen) await this.speak(this.queue.shift(), gen);
    if (gen === this.gen) this.running = false;
  }

  async speak(text, gen) {
    const cfg = this.config();
    if (!cfg) { this.ready = false; return; }
    const ctl = new AbortController();
    this.ctl = ctl;
    try {
      let url, headers, body;
      if (cfg.provider === 'fish') {
        url = 'https://api.fish.audio/v1/tts';
        headers = { Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json', model: 's2.1-pro-free' };
        body = { text, format: 'pcm', sample_rate: 24000, latency: 'low' };
        if (cfg.voiceId) body.reference_id = cfg.voiceId;
      } else {
        url = 'https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(cfg.voiceId) + '/stream?output_format=pcm_24000';
        headers = { 'xi-api-key': cfg.key, 'Content-Type': 'application/json', Accept: 'audio/pcm' };
        body = { text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.5, similarity_boost: 0.75 } };
      }
      const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: ctl.signal });
      if (!response.ok) {
        const detail = (await response.text()).slice(0, 500);
        throw new Error(cfg.provider + ' HTTP ' + response.status + (detail ? ': ' + detail : ''));
      }
      this.ready = true;
      const reader = response.body.getReader();
      let pending = Buffer.alloc(0);
      for (;;) {
        const { done, value } = await reader.read();
        if (gen !== this.gen) { try { await reader.cancel(); } catch {} return; }
        if (value && value.length) {
          pending = Buffer.concat([pending, Buffer.from(value)]);
          const size = pending.length & ~1;
          if (size >= 2400) {
            const out = pending.subarray(0, size);
            pending = Buffer.from(pending.subarray(size));
            this.onAudio(out.toString('base64'));
          }
        }
        if (done) break;
      }
      if (pending.length >= 2 && gen === this.gen) this.onAudio(pending.subarray(0, pending.length & ~1).toString('base64'));
    } catch (err) {
      if (gen === this.gen && err.name !== 'AbortError') {
        this.ready = false;
        this.log('API de voz falhou:', err.message);
      }
    } finally {
      if (this.ctl === ctl) this.ctl = null;
    }
  }

  async preview(texto) {
    const settings = this.getSettings();
    const cfg = this.config();
    if (!cfg) throw new Error(settings.voiceMode === 'elevenlabs' ? 'Informe a chave e o ID da voz ElevenLabs.' : settings.voiceMode === 'fish' ? 'Informe a chave da API Fish Audio.' : 'Selecione Fish Audio ou ElevenLabs em Provedor de voz.');
    let url, headers, body;
    if (cfg.provider === 'fish') {
      url = 'https://api.fish.audio/v1/tts';
      headers = { Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json', model: 's2.1-pro-free' };
      body = { text: String(texto), format: 'pcm', sample_rate: 24000, latency: 'low' };
      if (cfg.voiceId) body.reference_id = cfg.voiceId;
    } else {
      url = 'https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(cfg.voiceId) + '/stream?output_format=pcm_24000';
      headers = { 'xi-api-key': cfg.key, 'Content-Type': 'application/json', Accept: 'audio/pcm' };
      body = { text: String(texto), model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.5, similarity_boost: 0.75 } };
    }
    const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(45000) });
    if (!response.ok) throw new Error(cfg.provider + ' HTTP ' + response.status + ': ' + (await response.text()).slice(0, 350));
    const reader = response.body.getReader();
    const chunks = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (value && value.length) chunks.push(Buffer.from(value));
      if (done) break;
    }
    const audio = Buffer.concat(chunks);
    if (audio.length < 2) throw new Error('O serviço não retornou áudio.');
    return audio.subarray(0, audio.length & ~1);
  }

  falarDireto(texto) {
    if (!this.enabled || !this.config()) return false;
    this.turnDecided = true;
    this.pending += String(texto || '');
    this.drain(false);
    return true;
  }

  endTurn() {
    if (this.turnDecided) this.drain(true);
    this.turnText = '';
    this.pending = '';
    this.turnDecided = null;
  }

  stop() {
    this.gen++;
    if (this.ctl) this.ctl.abort();
    this.ctl = null;
    this.queue = [];
    this.pending = '';
    this.turnText = '';
    this.turnDecided = null;
    this.running = false;
  }

  shutdown() { this.stop(); }
}

module.exports = { VozApi, limpar };
