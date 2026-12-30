import http from "../lib/axios";
import replies from "./timiReplies.json";

const fixed = new Set(Object.values(replies));
const urls = new Map();

async function getAudio(text, signal) {
  if (urls.has(text)) return urls.get(text);
  const { data } = await http.post("/ai/tts", { text }, { timeout: 4500, signal });
  if (!data.audioUrl) throw Error("No audio");
  if (fixed.has(text)) urls.set(text, data.audioUrl);
  return data.audioUrl;
}

// Wait for speech to end before listening again. The action has already run.
export async function speak(text, player, signal, localOnly = false) {
  if (!text || signal.aborted) return;
  let url;
  if (!localOnly) {
    try { url = await getAudio(text, signal); } catch {}
  }
  if (signal.aborted) return;
  return new Promise(resolve => {
    let fallback = false, done = false;
    const timer = setTimeout(stop, 18000);
    function stop() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      player.onended = player.onerror = null;
      player.pause();
      if (fallback) window.speechSynthesis?.cancel();
      resolve();
    }
    function browserVoice() {
      if (fallback || done) return;
      if (!window.speechSynthesis) return stop();
      fallback = true;
      urls.delete(text);
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "vi-VN";
      utterance.onend = utterance.onerror = stop;
      window.speechSynthesis.speak(utterance);
    }
    signal.addEventListener("abort", stop);
    if (!url) return browserVoice();
    player.onended = stop;
    player.onerror = browserVoice;
    player.src = url;
    player.play().catch(browserVoice);
  });
}
