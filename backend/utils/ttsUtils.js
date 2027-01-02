const { ttsService } = require('../integrations/tts');

// Returns the address of a spoken clip, or null when no voice is available.
const generateTtsAudio = (text) => ttsService.getAudioUrl(text);

// Returns { url } of a stored clip, { contentType, pipe } for one being spoken, or null.
const openTtsAudio = (text) => ttsService.openAudio(text);

module.exports = {
  openTtsAudio,
  generateTtsAudio,
};
