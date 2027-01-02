const MINUTE = 60 * 1000;
const BUSY_REST_MS = MINUTE;
const SPENT_REST_MS = 60 * MINUTE;
const TIMEOUT_MS = 15 * 1000;
// The key (or its plan, or its voice) is the problem, so another key may still work.
const KEY_STATUSES = new Set([401, 402, 403, 429]);
const KEY_CODES = new Set(['quota_exceeded', 'payment_required', 'invalid_api_key', 'voice_not_found']);

// Only the vendor's short code is kept: its messages may repeat the key.
async function errorCode(response) {
  try {
    const { detail } = JSON.parse(await response.text());
    return [detail?.status, detail?.code, detail?.type].find((code) => /^[a-z_]+$/.test(code)) || '';
  } catch {
    return '';
  }
}

// A voice provider offers: name, isConfigured, clipId, synthesize, stream.
class ElevenLabsProvider {
  name = 'elevenlabs';

  constructor({ keys, fetch = globalThis.fetch, now = Date.now }) {
    this.keys = keys.map((key) => ({ ...key, restUntil: 0 }));
    this.fetch = fetch;
    this.now = now;
  }

  // ELEVENLABS_API_KEYS=key1,key2:voiceOfKey2 comes after the original ELEVENLABS_API_KEY.
  static fromEnv(env = process.env) {
    const keys = new Map();
    for (const entry of [env.ELEVENLABS_API_KEY, ...(env.ELEVENLABS_API_KEYS || '').split(',')]) {
      const [apiKey, voiceId = env.ELEVENLABS_VOICE_ID] = (entry || '').split(':').map((part) => part.trim());
      if (apiKey && voiceId && !keys.has(apiKey)) keys.set(apiKey, { apiKey, voiceId });
    }
    return new ElevenLabsProvider({ keys: [...keys.values()] });
  }

  isConfigured() {
    return this.keys.length > 0;
  }

  // The plain text, so clips made before there were adapters keep their names.
  clipId(text) {
    return text;
  }

  async synthesize(text) {
    return { body: Buffer.from(await (await this.open(text)).arrayBuffer()), contentType: 'audio/mpeg' };
  }

  // Same voice, but the body can be read while the rest is still being spoken.
  async stream(text) {
    return { body: (await this.open(text)).body, contentType: 'audio/mpeg' };
  }

  // ponytail: rests live in memory, so each server process finds a spent key by itself once an hour.
  async open(text) {
    const ready = this.keys.filter((key) => key.restUntil <= this.now());
    // With every key resting, still try the one due back first instead of going silent.
    const candidates = ready.length ? ready : [...this.keys].sort((a, b) => a.restUntil - b.restUntil).slice(0, 1);
    let lastError = new Error('ElevenLabs has no key');

    for (const key of candidates) {
      const response = await this.request(text, key);
      if (response.ok) return response;
      const code = await errorCode(response);
      lastError = new Error(`ElevenLabs ${response.status} ${code}`.trim());
      if (!KEY_STATUSES.has(response.status) && !KEY_CODES.has(code)) throw lastError;

      const spent = response.status !== 429 || code === 'quota_exceeded';
      key.restUntil = this.now() + (spent ? SPENT_REST_MS : BUSY_REST_MS);
      console.warn(`[TTS] Key ${this.keys.indexOf(key) + 1}/${this.keys.length} is resting: ${lastError.message}`);
    }
    throw lastError;
  }

  request(text, { apiKey, voiceId }) {
    return this.fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { Accept: 'audio/mpeg', 'xi-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: 'eleven_v3', voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  }
}

module.exports = ElevenLabsProvider;
