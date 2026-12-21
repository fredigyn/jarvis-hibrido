// Converte o microfone (já em 16 kHz) para PCM 16-bit em blocos de ~40 ms.
class PcmWorklet extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Int16Array(640);
    this.length = 0;
    this.energy = 0;
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    for (const sample of channel) {
      const s = Math.max(-1, Math.min(1, sample));
      this.buffer[this.length++] = s * 0x7fff;
      this.energy += s * s;
      if (this.length === this.buffer.length) {
        const rms = Math.sqrt(this.energy / this.length);
        const pcm = this.buffer.slice().buffer;
        this.port.postMessage({ pcm, rms }, [pcm]);
        this.length = 0;
        this.energy = 0;
      }
    }
    return true;
  }
}
registerProcessor('pcm-worklet', PcmWorklet);
