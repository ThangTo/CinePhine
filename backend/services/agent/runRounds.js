// The loop both assistants share: ask the LLM, run the tools it picked, show it the results.
const MAX_CALLS = 4;

function parseArgs(raw) {
  if (raw && typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw || '{}') || {};
  } catch {
    return {};
  }
}

// The LLM now and then writes "searchmovies" or "functions.search_movies" for search_movies.
const plainName = (name) => String(name || '').replace(/^functions\./, '').replace(/[^a-z]/gi, '').toLowerCase();

// GPT sometimes packs its calls into a single one named "parallel".
function unpack(call) {
  const uses = plainName(call.function?.name).endsWith('parallel') && parseArgs(call.function.arguments).tool_uses;
  if (!Array.isArray(uses)) return [call];
  return uses.map((use, i) => ({ id: call.id + '_' + i, type: 'function',
    function: { name: use?.recipient_name, arguments: JSON.stringify(use?.parameters || {}) } }));
}

/**
 * @param ask      ({ messages, tools, tool_choice }) => { content, toolCalls }
 * @param run      (name, args) => { result, ... }; `result` is what the LLM gets to see
 * @param rounds   how many times the LLM may pick tools
 * @param isDone   (outcomes of one round) => true when nobody needs the LLM to speak
 * @returns answer: the LLM's words, or null when the last round ended with tools. `messages` then holds what it has seen.
 */
async function runRounds({ ask, run, messages, tools, rounds = 1, isDone = () => false }) {
  const known = new Map(tools.map((t) => [plainName(t.function.name), t.function.name]));
  const outcomes = [];
  for (let round = 0; round < rounds; round++) {
    const reply = await ask({ messages, tools, tool_choice: 'auto' });
    const calls = (reply.toolCalls || []).flatMap(unpack)
      .map((c) => ({ ...c, function: { ...c.function, name: known.get(plainName(c.function?.name)) } }))
      .filter((c) => c.function.name).slice(0, MAX_CALLS);
    if (!calls.length && !reply.toolCalls?.length) return { answer: (reply.content || '').trim(), outcomes, messages };
    if (!calls.length) break;
    const latest = await Promise.all(calls.map(async (call) => {
      const args = parseArgs(call.function.arguments);
      return { name: call.function.name, args, call, out: await run(call.function.name, args) };
    }));
    outcomes.push(...latest);
    messages = [
      ...messages,
      // Non-empty content: the Gemini provider drops tool_calls and an empty turn breaks it.
      // A space, because the LLM repeats anything visible in its answer.
      { role: 'assistant', content: reply.content || ' ', tool_calls: calls },
      ...latest.map(({ call, out }) => ({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(out.result) })),
    ];
    if (isDone(latest)) break;
  }
  return { answer: null, outcomes, messages };
}

module.exports = { runRounds };
