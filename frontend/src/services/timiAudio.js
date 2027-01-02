import http from "../lib/axios";
import replies from "./timiReplies.json";

const fixed = new Set(Object.values(replies));
const urls = new Map();

// Safari asks for media in byte ranges, which a sentence still being spoken cannot answer.
const canStream = () => !window.GestureEvent;

/** Where to play `text` from. Other browsers get an address that starts sounding before the sentence is finished. */
export async function getAudio(text, signal) {
  if (canStream()) return `${http.defaults.baseURL}/ai/tts?text=${encodeURIComponent(text)}`;
  if (urls.has(text)) return urls.get(text);
  const { data } = await http.post("/ai/tts", { text }, { timeout: 10000, signal });
  if (!data.audioUrl) throw Error("No audio");
  if (fixed.has(text)) urls.set(text, data.audioUrl);
  return data.audioUrl;
}

// Wait for speech to end before listening again. The action has already run.
// Without a clip Timi stays silent: the reply is on the screen, and browser voices differ or are missing.
export async function speak(text, player, signal) {
  if (!text || signal.aborted) return;
  let url;
  try { url = await getAudio(text, signal); } catch {}
  if (!url || signal.aborted) return;
  return new Promise(resolve => {
    const timer = setTimeout(stop, 18000);
    function stop() {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      player.onended = player.onerror = null;
      player.pause();
      resolve();
    }
    signal.addEventListener("abort", stop);
    player.onended = player.onerror = stop;
    player.src = url;
    player.play().catch(stop);
  });
}
