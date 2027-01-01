const crypto = require('crypto');

// Turns text into the address of a stored clip. Knows no vendor: both parts are handed in.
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

  async findOrCreate(text) {
    const providers = this.providers.filter((provider) => provider.isConfigured());
    if (!providers.length || !this.storage.isConfigured()) {
      console.warn('[TTS] Voice or storage is not configured');
      return null;
    }
    for (const provider of providers) {
      try {
        const key = `tts-cache/${crypto.createHash('md5').update(provider.clipId(text)).digest('hex')}.mp3`;
        if (!await this.storage.exists(key)) {
          const { body, contentType } = await provider.synthesize(text);
          await this.storage.put(key, body, { contentType });
        }
        return this.storage.publicUrl(key);
      } catch (error) {
        console.error(`[TTS] ${provider.name} failed: ${error.message}`);
      }
    }
    return null;
  }
}

module.exports = TtsService;
