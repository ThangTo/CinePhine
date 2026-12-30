// Run from the monorepo to populate the same R2 objects served by /ai/tts.
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const replies = require('../../frontend/src/services/timiReplies.json');
const { generateTtsAudio } = require('../utils/ttsUtils');

(async () => {
  for (const text of new Set(Object.values(replies))) {
    if (!await generateTtsAudio(text)) throw Error('Unable to cache Timi audio');
  }
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
