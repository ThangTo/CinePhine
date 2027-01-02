// Timi's one agent: the same LLM call can search films and control the page.
const { complete, stream } = require('../llm');
const { runRounds } = require('../agent/runRounds');
const { loadUserProfile, fold, LOGIN_REQUIRED } = require('../agent/movieTools');
const { loadSiteKnowledge } = require('../agent/siteKnowledge');
const { TOOLS: SHARED_TOOLS, ACCOUNT_TOOLS, executeTool } = require('../agent/tools');
const { TOOLS: CONTROL_TOOLS, executeToolCalls } = require('./controlTools');
const { getSystemPrompt } = require('./prompt');
const { buttonFor, readScreen, planSteps, USE_PAGE } = require('./screen');
const { onlyWhenSaid } = require('./early');
const { pickAction, sayAccount } = require('./route');

const TOOL_ROUNDS = 2; // plus one last call that may only speak, or open a film when the user wants that
const SPOKEN_FILMS = 3;
const MAX_REPLY_CHARS = 420;

const withProperty = (tool, name, schema) => ({ ...tool, function: { ...tool.function,
  parameters: { ...tool.function.parameters, properties: { ...tool.function.parameters.properties, [name]: schema } } } });

// The LLM knows whether the request ends with the list, so a plain list needs no second call.
const NEXT = { type: 'string', enum: ['list', 'continue'],
  description: 'list = người dùng chỉ cần nghe danh sách phim. continue = còn phải làm tiếp với kết quả: mở một phim trong đó, hoặc trả lời câu hỏi về nó.' };
// Written by the LLM together with the search, so an answer that fits the question costs no second call.
const INTRO = { type: 'string',
  description: 'Khi next=list: lời dẫn ngắn đọc ngay trước tên phim, trả lời đúng điều người dùng hỏi, không kèm tên phim hay số lượng, vd "Phim mới nhất là", "Phim có Lý Hải đóng là", "Em gợi ý". Hỏi MỘT phim đứng nhất thì kèm count=1.' };
const LISTING = new Set(['search_movies', 'recommend_movies', 'get_my_library']);
const sharedTools = SHARED_TOOLS
  .filter((t) => LISTING.has(t.function.name) || ['get_movie_details', 'get_my_account', 'add_to_watchlist'].includes(t.function.name))
  .map((t) => (LISTING.has(t.function.name) ? withProperty(withProperty(t, 'next', NEXT), 'intro', INTRO) : t));
const controlTools = CONTROL_TOOLS.map((t) => (t.function.name !== 'play_specific_movie' ? t
  : withProperty(t, 'movie_id', { type: 'string', description: 'movie_id của phim, chỉ khi phim đó vừa có trong kết quả công cụ' })));
const TOOLS = [...controlTools, ...sharedTools, ...ACCOUNT_TOOLS];
// Saving a film writes to the account, so the LLM only gets that tool when the sentence asks for it.
const isSpeech = (text) => Boolean(text?.trim()) && !/^\s*[{[]|\bto=\w/.test(text);
// Read out loud, so no markdown.
const spoken = (text) => String(text || '').replace(/[*#_]/g, '').trim();
// Up to the last sentence that is complete, so nothing is read out as half a word.
const wholeSentences = (text) => text.match(/^.*[.!?](?=\s|$)/su)?.[0] || text;
const asksToSave = (text) => /\b(?:xem|coi) sau\b/.test(fold(text)) && !/\b(?:khong|dung)\b/.test(fold(text)) && !text.trim().endsWith('?');
const isControl = new Set(CONTROL_TOOLS.map((t) => t.function.name));
const changesAccount = new Set([...ACCOUNT_TOOLS.map((t) => t.function.name), 'add_to_watchlist']);

// A film found under another name may be the wrong one, so then the LLM may look again.
const isDetails = ({ name, args, out }) => name === 'get_movie_details' && out.movies?.length > 0
  && (args.movie_id === out.movies[0].id || fold(args.title) === fold(out.movies[0].title));
const isSettled = ({ name, args, out }) => (isControl.has(name) || out.commands
  ? out.commands.length > 0 || Boolean(out.directReply)
  : LISTING.has(name) && out.movies?.length > 0 && args.next !== 'continue');

function openFound(film, args) {
  const payload = { id: film.id };
  if (Number.isInteger(args.episode_number) && args.episode_number > 0) payload.ep = args.episode_number;
  if (['vietsub', 'long-tieng', 'thuyet-minh'].includes(args.audio_type)) payload.audio = args.audio_type;
  return { commands: [{ action: 'VOICE_CMD_NAVIGATE_TO_WATCH', payload }], directReply: 'Em mở phim ' + film.title + '.' };
}

// What a change to the account means for the page: show it, or ask first.
function onPage(out) {
  if (!out.say) return out;
  const commands = [out.account && { action: 'VOICE_CMD_ACCOUNT', payload: out.account },
    out.confirm && { action: 'VOICE_CMD_CONFIRM', payload: out.confirm }].filter(Boolean);
  return { ...out, commands, directReply: out.say };
}

// "Phim gì mà..., "phim đó tên gì": a guess without searching is often a name that is not on the site.
const forgotName = (text) => /\bphim (?:gi|nao) (?:ma|ve)\b|\b(?:la|do|ay) (?:la )?phim (?:gi|nao)\b|\bphim (?:do|ay) (?:co )?ten (?:la )?gi\b/.test(fold(text));

// Accents stay: without them the film "Lạ" is in every "là". Longest first, so "Yêu" is not found inside another title.
const plainWords = (text) => ' ' + String(text || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
function namedIn(reply, films) {
  let rest = plainWords(reply);
  const named = new Set([...films].sort((a, b) => b.title.length - a.title.length).filter(({ title }) => {
    const words = plainWords(title);
    if (!words.trim() || !rest.includes(words)) return false;
    rest = rest.replaceAll(words, ' | ');
    return true;
  }));
  return films.filter((film) => named.has(film));
}

const wantsToOpen = (text) => /\b(?:mo|bat|xem|coi|phat|chieu)\b/.test(fold(text));

const MAX_INTRO_CHARS = 80;
function introOf({ args, out }) {
  const intro = typeof args.intro === 'string' && isSpeech(args.intro) ? spoken(args.intro).replace(/[\s.,:!?]+$/, '') : '';
  // A note means the search had to drop a condition that these words may still promise.
  const { note, scoreNote, unknownFilters } = out.result || {};
  return intro && intro.length <= MAX_INTRO_CHARS && !note && !scoreNote && !unknownFilters ? intro : 'Em gợi ý';
}

// For tools whose result goes back to the LLM, which takes long enough for the user to wonder.
const waitFor = (name) => (name === 'get_movie_details' ? 'Em đang xem thông tin phim, bạn đợi em xíu nhé.' : 'Em đang tìm phim, bạn đợi em xíu nhé.');
const isSlow = ({ name, args, out }) => name === 'get_movie_details' || (LISTING.has(name) && (args.next === 'continue' || out?.movies?.length === 0));

// The last call may only speak. Its first sentence is handed over as soon as it is complete.
async function writeAnswer({ request, ask, write, onSentence }) {
  if (!onSentence) return (await ask(request)).content;
  let text = '';
  let said = false;
  const onToken = (token) => {
    text += token;
    // A full stop inside "7.5" has no space after it.
    const first = !said && isSpeech(text) && spoken(text).match(/^.{15,}?[.!?](?=\s)/su);
    if (!first) return;
    said = true;
    onSentence(first[0]);
  };
  try {
    const words = (await write({ ...request, onToken })).content || text;
    return said || isSpeech(words) ? words : (await ask(request)).content;
  } catch (error) {
    console.warn('[Timi] Answer broke off:', error.message);
    // What was already spoken cannot be taken back, so keep it.
    if (said) return wholeSentences(text);
    return (await ask(request)).content;
  }
}

async function runTimiAgent({
  transcript, context, history, user, onSentence, onWait, ask: askOnce = complete, write = stream, sharedTool = executeTool,
  loadProfile = loadUserProfile, loadKnowledge = loadSiteKnowledge, route = pickAction,
}) {
  const screen = readScreen(context);
  const userId = user?.id || null;
  const shownIds = Array.isArray(context.shown_ids) ? context.shown_ids.filter((id) => /^[a-f0-9]{24}$/i.test(id)).slice(-30) : [];
  const found = new Map();
  // Now and then the LLM answers with nothing at all, or writes its tool call out as words.
  const ask = async (turn) => {
    const reply = await askOnce(turn);
    return isSpeech(reply.content) || reply.toolCalls?.length ? reply : askOnce(turn);
  };
  // Both start at once: a simple wish is chosen long before the LLM answers, and any other loses no time.
  const choosing = route(transcript, context);
  let chosen = null;
  const askFirst = async (turn) => {
    const answering = ask(turn);
    answering.catch(() => {}); // it may fail after nobody waits for it any more
    chosen = await choosing;
    return chosen || answering;
  };
  const opens = wantsToOpen(transcript);
  let rounds = 0;
  let waiting = false;
  let searched = false;
  const sayWait = (call) => {
    if (waiting || !isSlow(call)) return;
    waiting = true;
    onWait?.(waitFor(call.name));
  };

  const run = async (name, args) => {
    if (name === 'use_page') {
      const plan = screen && planSteps(args, screen);
      return plan ? { result: { ok: true }, commands: [{ action: 'VOICE_CMD_USE_PAGE', payload: plan }] }
        : { result: { error: 'no_such_control', message: 'Chỉ dùng số có trong phần TRÊN MÀN HÌNH.' }, commands: [] };
    }
    if (changesAccount.has(name)) onlyWhenSaid(context);
    const button = name === 'scroll_page' && screen && buttonFor(args.section, screen);
    if (button) return run('use_page', { steps: [{ control: button }] });
    if (isControl.has(name)) {
      const film = name === 'play_specific_movie' && found.get(args.movie_id);
      const done = film ? openFound(film, args)
        : await executeToolCalls([{ function: { name, arguments: args } }], user, { ...context, _transcript: transcript });
      return { ...done, result: { ok: done.commands.length > 0, message: done.directReply || undefined } };
    }
    searched ||= LISTING.has(name);
    sayWait({ name, args });
    // With few films to choose from, the right one is easily left out.
    const wanted = args.next === 'continue' ? { ...args, count: undefined } : args;
    const got = await sharedTool(name, wanted, { userId, shownIds });
    const out = onPage(chosen ? { ...got, say: got === LOGIN_REQUIRED ? 'Bạn đăng nhập để em xem giúp nhé.' : sayAccount(args.about, got.result) } : got);
    sayWait({ name, args, out });
    for (const { id, title } of out.movies || []) found.set(id, { id, title });
    return out;
  };

  const [profile, knowledge] = await Promise.all([loadProfile(userId), loadKnowledge()]);
  const request = { scope: 'TIMI', max_tokens: 400, temperature: 0.3 };
  const { answer, outcomes, messages } = await runRounds({
    ask: (turn) => (rounds ? ask : askFirst)({ ...request, ...turn,
      ...(rounds++ === TOOL_ROUNDS && { tools: turn.tools.filter((t) => t.function.name === 'play_specific_movie') }),
      ...(!searched && forgotName(transcript) && { tool_choice: 'required' }) }),
    run,
    messages: [
      { role: 'system', content: getSystemPrompt(context, { user, profile, knowledge, screen }) },
      ...history,
      { role: 'user', content: transcript },
    ],
    tools: [...TOOLS.filter((t) => t.function.name !== 'add_to_watchlist' || asksToSave(transcript)), ...(screen ? [USE_PAGE] : [])],
    rounds: TOOL_ROUNDS + (opens ? 1 : 0),
    isDone: (latest) => latest.every((outcome) => isSettled(outcome) || isDetails(outcome)),
  });

  const commands = outcomes.flatMap(({ out }) => out.commands || []);
  const directReply = outcomes.map(({ out }) => out.directReply).filter(Boolean).pop();
  if (commands.length || directReply) {
    return { success: true, commands, reply: directReply || answer || 'Dạ được ạ!' };
  }

  const last = outcomes[outcomes.length - 1];
  if (answer === null && last && isSettled(last)) {
    const listed = last.out.movies.slice(0, SPOKEN_FILMS).map(({ id, title }) => ({ id, title }));
    // One film is a yes or no question, which the page answers through its pending choice.
    return listed.length === 1
      ? { success: true, chat: true, reply: introOf(last) + ' ' + listed[0].title + '. Bạn có muốn xem không?',
        commands: [{ action: 'VOICE_CMD_CHOOSE', payload: { choices: listed } }] }
      : { success: true, chat: true, commands, movies: listed,
        reply: introOf(last) + ' ' + listed.map((m) => m.title).join(', ') + '. Bạn chọn phim thứ mấy?' };
  }
  const words = answer ?? await writeAnswer({ request: { ...request, messages }, ask, write, onSentence });
  const full = isSpeech(words) ? spoken(words) : '';
  const reply = full.length > MAX_REPLY_CHARS ? wholeSentences(full.slice(0, MAX_REPLY_CHARS)) : full;
  const films = [...found.values()];
  const named = namedIn(reply, films);
  const movies = (named.length ? named : films).slice(0, SPOKEN_FILMS);
  return { success: outcomes.length > 0, chat: true, commands, movies, reply: reply || 'Em chưa nghe rõ, bạn nói lại giúp em nhé.' };
}

module.exports = { runTimiAgent, TOOLS };
