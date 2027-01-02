// CinePhine chat agent. History comes from the DB session, never from the client.
// Flow: complete() with tools -> run tool calls in parallel -> stream the final answer.
const Chat = require('../../models/chat.model');
const llm = require('../llm');
const { runRounds } = require('../agent/runRounds');
const { buildSystemPrompt } = require('./prompt');
const { loadUserProfile, loadCurrentMovie } = require('../agent/movieTools');
const { loadSiteKnowledge } = require('../agent/siteKnowledge');
const { TOOLS, executeTool } = require('../agent/tools');

const MAX_MESSAGE_CHARS = 2000;
const HISTORY_MESSAGES = 12;
const MAX_MOVIES = 8;
const MAX_IMAGE_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const IMAGE_ONLY_TEXT = 'Gửi một ảnh';
const IMAGE_ONLY_PROMPT = 'Hãy mô tả ảnh này và trả lời theo ngữ cảnh CinePhine nếu ảnh liên quan đến phim.';
const FALLBACK_ANSWER =
  'Hiện tại hệ thống trợ lý AI đang quá tải hoặc gặp sự cố tạm thời. Bạn thử lại sau ít phút, hoặc dùng thanh tìm kiếm trên CinePhine nhé.';
const STATUS_TEXT = {
  search_movies: 'Đang tìm phim...',
  get_movie_details: 'Đang xem thông tin phim...',
  recommend_movies: 'Đang chọn phim hợp gu bạn...',
  get_my_library: 'Đang xem thư viện của bạn...',
  get_my_account: 'Đang xem tài khoản của bạn...',
  add_to_watchlist: 'Đang thêm vào danh sách xem sau...',
  open_movie: 'Đang mở phim...',
  update_memory: 'Đang ghi nhớ sở thích của bạn...',
  suggest_replies: 'Đang soạn gợi ý...',
};
const MAX_SUGGESTIONS = 4;
const MAX_SHOWN_IDS = 60;

function normalizeImageAttachmentData(data) {
  const value = String(data || '').trim();
  if (!value) throw new Error('Image attachment data is required');

  const base64 = value.includes(',') ? value.split(',').pop().trim() : value;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 === 1) {
    throw new Error('Invalid image attachment data');
  }

  const decoded = Buffer.from(base64, 'base64');
  if (decoded.length === 0) throw new Error('Invalid image attachment data');
  if (decoded.length > MAX_IMAGE_ATTACHMENT_BYTES) throw new Error('Image attachment exceeds 5MB limit');
  return base64;
}

function normalizeChatAttachments(attachments = []) {
  if (!attachments) return [];
  if (!Array.isArray(attachments)) throw new Error('Chat attachments must be an array');
  if (attachments.length > 1) throw new Error('Only one image attachment is supported');

  return attachments.map((attachment) => {
    const type = attachment?.type || 'image';
    if (type !== 'image') throw new Error(`Unsupported attachment type: ${type}`);
    const mimeType = String(attachment?.mime_type || attachment?.mimeType || '').toLowerCase();
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) throw new Error(`Unsupported image type: ${mimeType || 'unknown'}`);
    return { type: 'image', mime_type: mimeType, data: normalizeImageAttachmentData(attachment?.data) };
  });
}

function buildUserContent(text, attachments) {
  if (!attachments.length) return text;
  return [
    { type: 'text', text },
    ...attachments.map((a) => ({ type: 'image_url', image_url: { url: `data:${a.mime_type};base64,${a.data}` } })),
  ];
}

// llmStream may return an async iterator, call onToken, or resolve to { content }.
// Nothing streamed + error -> fall back to complete(). Partial stream + error -> keep the partial.
async function streamAnswer({ messages, onToken, llmStream, llmComplete }) {
  let streamed = '';
  const emit = (token) => {
    if (!token) return;
    streamed += token;
    onToken(token);
  };
  try {
    const result = llmStream({ scope: 'CHATBOT', messages, temperature: 0.6, onToken: emit });
    if (result && typeof result[Symbol.asyncIterator] === 'function') {
      for await (const chunk of result) emit(typeof chunk === 'string' ? chunk : chunk?.content);
    } else {
      const resolved = await result;
      if (!streamed) emit(resolved?.content);
    }
  } catch (error) {
    if (!streamed) {
      const resolved = await llmComplete({ scope: 'CHATBOT', messages, temperature: 0.6 });
      emit(resolved?.content);
    } else {
      console.error('[chat] stream broke mid-answer:', error.message);
    }
  }
  return streamed;
}

function collectUiPayload(results) {
  const seen = new Set();
  const movies = results
    .flatMap(({ out }) => out.movies || [])
    .filter((m) => !seen.has(m.id) && seen.add(m.id))
    .slice(0, MAX_MOVIES);
  const actions = results.map(({ out }) => out.action).filter(Boolean);
  const pick = (key) => [...new Set(results.flatMap(({ out }) => out[key] || []))].slice(0, MAX_SUGGESTIONS);
  // The LLM's own quick replies (asking back) win; otherwise discovery tools' default next steps.
  const own = pick('suggestions');
  const suggestions = own.length ? own : movies.length ? pick('nextSteps') : [];
  return { movies, actions, suggestions };
}

/**
 * Runs one chat turn. onEvent receives { type: 'status'|'movies'|'action'|'token', ... }.
 * deps are injectable for tests.
 * @returns {Promise<{answer: string, movies: object[], actions: object[]}>}
 */
async function runAgent({ userId = null, message, metadata = {}, sessionId, attachments, onEvent = () => {}, deps = {} }) {
  const {
    chatModel = Chat,
    llmComplete = llm.complete,
    llmStream = llm.stream,
    loadProfile = loadUserProfile,
    loadMovie = loadCurrentMovie,
    loadKnowledge = loadSiteKnowledge,
    toolDeps,
  } = deps;

  const files = normalizeChatAttachments(attachments);
  let userText = String(message || '').trim().slice(0, MAX_MESSAGE_CHARS);
  if (!userText && !files.length) throw new Error('Message is required');
  if (!userText) userText = IMAGE_ONLY_TEXT;
  const promptText = files.length && userText === IMAGE_ONLY_TEXT ? IMAGE_ONLY_PROMPT : userText;

  const [session, profile, currentMovie, knowledge] = await Promise.all([
    chatModel.findOrCreateSession({ userId, sessionId }).catch((error) => {
      console.error('[chat] load session failed:', error.message);
      return null;
    }),
    loadProfile(userId),
    loadMovie(metadata?.movieId),
    loadKnowledge(),
  ]);

  const history = (session?.messages || []).slice(-HISTORY_MESSAGES).map(({ role, content }) => ({ role, content }));
  const page = String(metadata?.page || '').replace(/[^\w\-/.]/g, '').slice(0, 120);
  const messages = [
    { role: 'system', content: buildSystemPrompt({ profile, page, currentMovie, knowledge }) },
    ...history,
    { role: 'user', content: buildUserContent(promptText, files) },
  ];

  const onToken = (content) => onEvent({ type: 'token', content });
  let answer = '';
  let ui = { movies: [], actions: [], suggestions: [] };
  try {
    const first = await runRounds({
      ask: (turn) => llmComplete({ scope: 'CHATBOT', temperature: 0.4, ...turn }),
      run: (name, args) => {
        onEvent({ type: 'status', text: STATUS_TEXT[name] || 'Đang xử lý...' });
        return executeTool(name, args, { userId, deps: toolDeps, shownIds: session?.shownMovieIds || [] });
      },
      messages,
      tools: TOOLS,
    });
    if (first.answer !== null) {
      answer = first.answer;
      if (answer) onToken(answer);
    } else {
      // ponytail: one tool round, then a streamed answer; raise `rounds` when a tool needs another tool's output.
      ui = collectUiPayload(first.outcomes);
      if (ui.movies.length) onEvent({ type: 'movies', movies: ui.movies });
      ui.actions.forEach((action) => onEvent({ type: 'action', action }));
      if (ui.suggestions.length) onEvent({ type: 'suggestions', options: ui.suggestions });
      answer = await streamAnswer({ messages: first.messages, onToken, llmStream, llmComplete });
    }
  } catch (error) {
    console.error('[chat] agent failed:', error.message);
  }

  if (!answer.trim()) {
    answer = FALLBACK_ANSWER;
    onToken(answer);
  }

  if (session) {
    try {
      if (ui.movies.length) {
        // Saved by addMessage's save() below.
        session.shownMovieIds = [...new Set([...(session.shownMovieIds || []), ...ui.movies.map((m) => m.id)])].slice(-MAX_SHOWN_IDS);
      }
      await session.addMessage('user', userText);
      await session.addMessage('assistant', answer);
    } catch (error) {
      console.error('[chat] save messages failed:', error.message);
    }
  }

  return { answer, ...ui };
}

module.exports = { runAgent };
