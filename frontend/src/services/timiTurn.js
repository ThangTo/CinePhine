import { isControl, isGoodbye } from "./timiCommands";
import { isTimiName } from "./timiSpeech";

const FOLLOW_UP = 8000;
const ANSWER = 10000;
const MIN_WAIT = 1000;
// ponytail: a plain cap so a noisy room cannot keep one call open forever.
const MAX_ROUNDS = 20;

// "Hey Timi" said again out of habit. A bare "hai" is the number two, and longer text is a command.
const isCall = text => isTimiName(text) && /m/i.test(text) && text.trim().split(/\s+/).length <= 3;

const isForTimi = text => isControl(text) || isGoodbye(text) || isCall(text);

async function listenOnce(listen, timeout, quietErrors, accept) {
  try {
    return await listen(timeout, accept);
  } catch (e) {
    if (quietErrors && e.message === "unclear") return "";
    throw e;
  }
}

// Between commands a film can speak too, so only clear player controls count, within one fixed wait.
async function listenForControl(listen) {
  const end = Date.now() + FOLLOW_UP;
  for (let left = FOLLOW_UP; left >= MIN_WAIT; left = end - Date.now()) {
    const text = await listenOnce(listen, left, true, isForTimi);
    if (isForTimi(text)) return text;
  }
  return "";
}

// One "Hey Timi" opens a conversation: keep taking commands until the user stops talking.
export async function converse(session, { listen, respond, called, audible, timeout }) {
  // Whether Timi now expects an answer, so any words count.
  let asked = false;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    session.followUp = round > 0;
    let text;
    try {
      text = round && !asked && audible() ? await listenForControl(listen)
        : await listenOnce(listen, !round ? timeout : asked ? ANSWER : FOLLOW_UP, round > 0);
    } catch (e) {
      // Saying nothing is not an error, Timi just waits for the next call.
      if (e.message === "no-speech") return;
      throw e;
    }
    if (!text) return;
    if (isGoodbye(text) && !session.pending) {
      session.chat = false;
      return;
    }
    if (!asked && isCall(text)) {
      await called();
      asked = true;
      continue;
    }
    asked = await respond(text);
  }
}
