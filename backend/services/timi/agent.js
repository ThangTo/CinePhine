// Timi's one agent: the same LLM call can search films and control the page.
const { complete } = require('../llm');
const { runRounds } = require('../agent/runRounds');
const { TOOLS: FILM_TOOLS, executeTool, loadUserProfile, fold } = require('../agent/movieTools');
const { TOOLS: CONTROL_TOOLS, executeToolCalls } = require('./controlTools');
const { getSystemPrompt } = require('./prompt');

const TOOL_ROUNDS = 2; // plus one last call that may only speak
const SPOKEN_FILMS = 3;
const MAX_REPLY_CHARS = 420;

const withProperty = (tool, name, schema) => ({ ...tool, function: { ...tool.function,
  parameters: { ...tool.function.parameters, properties: { ...tool.function.parameters.properties, [name]: schema } } } });

// The LLM knows whether the request ends with the list, so a plain list needs no second call.
const NEXT = { type: 'string', enum: ['list', 'continue'],
  description: 'list = người dùng chỉ cần nghe danh sách phim. continue = còn phải làm tiếp với kết quả: mở một phim trong đó, hoặc trả lời câu hỏi về nó.' };
const LISTING = new Set(['search_movies', 'recommend_movies', 'get_my_library']);
const filmTools = FILM_TOOLS
  .filter((t) => LISTING.has(t.function.name) || ['get_movie_details', 'add_to_watchlist'].includes(t.function.name))
  .map((t) => (LISTING.has(t.function.name) ? withProperty(t, 'next', NEXT) : t));
const controlTools = CONTROL_TOOLS.map((t) => (t.function.name !== 'play_specific_movie' ? t
  : withProperty(t, 'movie_id', { type: 'string', description: 'movie_id của phim, chỉ khi phim đó vừa có trong kết quả công cụ' })));
const TOOLS = [...controlTools, ...filmTools];
// Saving a film writes to the account, so the LLM only gets that tool when the sentence asks for it.
const asksToSave = (text) => /\b(?:xem|coi) sau\b/.test(fold(text)) && !/\b(?:khong|dung)\b/.test(fold(text)) && !text.trim().endsWith('?');
const isControl = new Set(CONTROL_TOOLS.map((t) => t.function.name));

const isSettled = ({ name, args, out }) => (isControl.has(name)
  ? out.commands.length > 0 || Boolean(out.directReply)
  : LISTING.has(name) && out.movies?.length > 0 && args.next !== 'continue');

function openFound(film, args) {
  const payload = { id: film.id };
  if (Number.isInteger(args.episode_number) && args.episode_number > 0) payload.ep = args.episode_number;
  if (['vietsub', 'long-tieng', 'thuyet-minh'].includes(args.audio_type)) payload.audio = args.audio_type;
  return { commands: [{ action: 'VOICE_CMD_NAVIGATE_TO_WATCH', payload }], directReply: 'Em mở phim ' + film.title + '.' };
}

async function runTimiAgent({ transcript, context, history, user, ask = complete, filmTool = executeTool, loadProfile = loadUserProfile }) {
  const userId = user?.id || null;
  const shownIds = Array.isArray(context.shown_ids) ? context.shown_ids.filter((id) => /^[a-f0-9]{24}$/i.test(id)).slice(-30) : [];
  const found = new Map();

  const run = async (name, args) => {
    if (isControl.has(name)) {
      const film = name === 'play_specific_movie' && found.get(args.movie_id);
      const done = film ? openFound(film, args)
        : await executeToolCalls([{ function: { name, arguments: args } }], user, { ...context, _transcript: transcript });
      return { ...done, result: { ok: done.commands.length > 0, message: done.directReply || undefined } };
    }
    const out = await filmTool(name, args, { userId, shownIds });
    for (const { id, title } of out.movies || []) found.set(id, { id, title });
    return out;
  };

  const request = { scope: 'TIMI', max_tokens: 400, temperature: 0.3 };
  const { answer, outcomes, messages } = await runRounds({
    ask: (turn) => ask({ ...request, ...turn }),
    run,
    messages: [
      { role: 'system', content: getSystemPrompt(context, user, await loadProfile(userId)) },
      ...history,
      { role: 'user', content: transcript },
    ],
    tools: asksToSave(transcript) ? TOOLS : TOOLS.filter((t) => t.function.name !== 'add_to_watchlist'),
    rounds: TOOL_ROUNDS,
    isDone: (latest) => latest.every(isSettled),
  });

  const commands = outcomes.flatMap(({ out }) => out.commands || []);
  const directReply = outcomes.map(({ out }) => out.directReply).filter(Boolean).pop();
  if (commands.length || directReply) {
    return { success: true, commands, reply: directReply || answer || 'Dạ được ạ!' };
  }

  const movies = [...found.values()].slice(0, SPOKEN_FILMS);
  const last = outcomes[outcomes.length - 1];
  if (answer === null && last && isSettled(last)) {
    const listed = last.out.movies.slice(0, SPOKEN_FILMS).map(({ id, title }) => ({ id, title }));
    // One film is a yes or no question, which the page answers through its pending choice.
    return listed.length === 1
      ? { success: true, chat: true, reply: 'Em gợi ý ' + listed[0].title + '. Bạn có muốn xem không?',
        commands: [{ action: 'VOICE_CMD_CHOOSE', payload: { choices: listed } }] }
      : { success: true, chat: true, commands, movies: listed,
        reply: 'Em gợi ý ' + listed.map((m) => m.title).join(', ') + '. Bạn chọn phim thứ mấy?' };
  }
  const words = answer ?? (await ask({ ...request, messages })).content;
  const reply = String(words || '').replace(/[*#_]/g, '').trim().slice(0, MAX_REPLY_CHARS);
  return { success: outcomes.length > 0, chat: true, commands, movies, reply: reply || 'Mình không hiểu ý bạn!' };
}

module.exports = { runTimiAgent, TOOLS };
