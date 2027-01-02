const timi = require('../services/timi');
const { NotYetSaid } = require('../services/timi/early');
const { generateTtsAudio, openTtsAudio } = require('../utils/ttsUtils');

const processVoiceCommand = async (req, res) => {
  try {
    const { context = {}, history = [], transcript, stream } = req.body;

    if (!transcript || typeof transcript !== 'string' || !transcript.trim()) {
      return res.status(400).json({ success: false, commands: [], reply: 'Em không nghe rõ!' });
    }

    if (transcript.length > 1000 || !context || typeof context !== 'object' || Array.isArray(context)) {
      return res.status(400).json({ success: false, commands: [], reply: 'Yêu cầu không hợp lệ.' });
    }
    // A slow answer goes out as lines of JSON: a word to wait, its first sentence, then the whole result.
    const send = (line) => {
      if (!res.headersSent) res.set({ 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
      res.write(JSON.stringify(line) + '\n');
    };
    const answer = await timi.handleSentence({
      transcript, context, history, user: req.user || null, ...(stream === true && { onWait: (wait) => send({ wait }), onSentence: (say) => send({ say }) }),
    });
    return res.headersSent ? res.end(JSON.stringify(answer)) : res.json(answer);
  } catch (err) {
    if (err instanceof NotYetSaid) return res.end(JSON.stringify({ again: true }));
    if (res.headersSent) return res.destroy();
    if (err.name === 'AbortError') return res.json({ success: false, commands: [], reply: 'Đường truyền đang bị nghẽn ạ.' });
    console.error('[Timi AI] Error:', err.message);
    return res.status(500).json({ success: false, commands: [], reply: 'Xin lỗi, Timi gặp lỗi hệ thống.' });
  }
};

const isSpeakable = (text) => typeof text === 'string' && text.trim() && text.length <= 500;

// For an <audio> element, which can only GET: it starts playing while the sentence is still being spoken.
const streamVoiceAudio = async (req, res) => {
  const { text } = req.query;
  if (!isSpeakable(text)) return res.status(400).json({ success: false, message: 'Missing text parameter' });
  try {
    const clip = await openTtsAudio(text);
    if (!clip) return res.status(503).json({ success: false, message: 'Failed to generate TTS' });
    res.set('Cache-Control', 'public, max-age=86400');
    if (clip.url) return res.redirect(clip.url);
    // X-Accel-Buffering: nginx would otherwise hold the sound back until it has all of it.
    res.set({ 'Content-Type': clip.contentType, 'X-Accel-Buffering': 'no' });
    await clip.pipe(res);
  } catch (err) {
    console.error('[TTS stream] Error:', err.message);
    // A cut connection tells the player (and its cache) that the clip is incomplete.
    if (res.headersSent) return res.destroy();
    res.set('Cache-Control', 'no-store');
    return res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
};

const generateVoiceAudio = async (req, res) => {
  try {
    const { text } = req.body;
    if (!isSpeakable(text)) {
      return res.status(400).json({ success: false, message: 'Missing text parameter' });
    }

    const audioUrl = await generateTtsAudio(text);
    if (!audioUrl) return res.status(500).json({ success: false, message: 'Failed to generate TTS' });

    return res.json({ success: true, audioUrl });
  } catch (err) {
    console.error('[TTS Controller API] Error:', err);
    return res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
};

module.exports = { processVoiceCommand, generateVoiceAudio, streamVoiceAudio };
