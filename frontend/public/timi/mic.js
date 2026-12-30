// Average the device-rate input into mono 16 kHz PCM, in 40 ms blocks.
class TimiMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.phase = this.count = this.sum = this.pos = 0;
    this.block = new Float32Array(640);
  }
  process(inputs) {
    const mono = inputs[0]?.[0];
    if (!mono) return true;
    for (const x of mono) {
      this.sum += x;
      this.count++;
      this.phase += 16000;
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      this.block[this.pos++] = this.sum / this.count;
      this.count = this.sum = 0;
      if (this.pos === this.block.length) {
        this.port.postMessage(this.block);
        this.pos = 0;
      }
    }
    return true;
  }
}
registerProcessor("timi-mic", TimiMic);
