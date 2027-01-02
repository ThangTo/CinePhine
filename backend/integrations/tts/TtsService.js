const crypto = require('crypto');

// Turns text into speech: the address of a stored clip, or the sound itself while it is being made. Knows no vendor: both parts are handed in.
class TtsService {
  constructor({ providers, storage }) {
    this.providers = providers;
    this.storage = storage;
    this.pending = new Map();
  }

  // Null means "no voice right now"; callers still show the words.
  getAudioUrl(text) {
    const clean = typeof text === 'string' ? text.trim() : '';
    if (!clean) return Promise.resolve(null);
    if (!this.pending.has(clean)) {
      this.pending.set(clean, this.findOrCreate(clean).finally(() => this.pending.delete(clean)));
    }
    return this.pending.get(clean);
  }

  findOrCreate(text) {
    return this.find(text, async (provider, key) => {
      const { body, contentType } = await provider.synthesize(text);
      await this.storage.put(key, body, { contentType });
      return this.storage.publicUrl(key);
    }, (url) => url);
  }

  /**
   * The quick way to be heard: { url } of a stored clip, or { contentType, pipe(out) } for a new one,
   * which plays as the vendor speaks and is stored after the last word. Null means "no voice right now".
   */
  async openAudio(text) {
    const clean = typeof text === 'string' ? text.trim() : '';
    if (!clean) return null;
    return this.find(clean, async (provider, key) => {
      const { body, contentType } = await provider.stream(clean);
      return { contentType, pipe: (out) => this.pipe(body, out, key, contentType) };
    }, (url) => ({ url }));
  }

  // Runs to the end even if the listener leaves: the sentence is already paid for.
  // ponytail: ignores a slow listener's backpressure, a sentence is at most a few hundred KB.
  async pipe(body, out, key, contentType) {
    const chunks = [];
    for await (const chunk of body) {
      chunks.push(chunk);
      if (!out.destroyed) out.write(chunk);
    }
    out.end();
    try {
      await this.storage.put(key, Buffer.concat(chunks), { contentType });
    } catch (error) {
      console.error(`[TTS] Clip not stored: ${error.message}`);
    }
  }

  async find(text, create, stored) {
    const providers = this.providers.filter((provider) => provider.isConfigured());
    if (!providers.length || !this.storage.isConfigured()) {
      console.warn('[TTS] Voice or storage is not configured');
      return null;
    }
    for (const provider of providers) {
      try {
        const key = `tts-cache/${crypto.createHash('md5').update(provider.clipId(text)).digest('hex')}.mp3`;
        if (await this.storage.exists(key)) return stored(this.storage.publicUrl(key));
        return await create(provider, key);
      } catch (error) {
        console.error(`[TTS] ${provider.name} failed: ${error.message}`);
      }
    }
    return null;
  }
}

module.exports = TtsService;
