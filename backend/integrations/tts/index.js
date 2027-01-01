const TtsService = require('./TtsService');
const ElevenLabsProvider = require('./elevenlabs.provider');
const storage = require('../storage');

// Add a voice vendor here, then name it in TTS_PROVIDERS (tried from left to right).
const PROVIDERS = {
  elevenlabs: () => ElevenLabsProvider.fromEnv(),
};

function createProviders(names, registry = PROVIDERS) {
  return names.split(',').map((name) => name.trim()).filter(Boolean).map((name) => {
    if (!Object.hasOwn(registry, name)) {
      throw new Error(`TTS provider "${name}" is unknown. Available: ${Object.keys(registry).join(', ')}`);
    }
    return registry[name]();
  });
}

const ttsService = new TtsService({ providers: createProviders(process.env.TTS_PROVIDERS || 'elevenlabs'), storage });

module.exports = { createProviders, ttsService };
