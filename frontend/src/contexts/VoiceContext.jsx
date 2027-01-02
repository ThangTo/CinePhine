import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import useAuth from "hooks/useAuth";
import { useNavigate } from "react-router-dom";
import { inTurn } from "services/timiAudio";
import { dropEarly, isDone, runCommand, startEarly } from "services/timiCommands";
import { isFilmAudible } from "services/timiPlayer";
import { checkActive, createSpeech } from "services/timiSpeech";
import { converse } from "services/timiTurn";

const VoiceContext = createContext();

const MODEL_URL = process.env.REACT_APP_MODEL_URL || "https://teachablemachine.withgoogle.com/models/EdvGvkVEl/";
const WAKE_WORD_THRESHOLD = process.env.REACT_APP_WAKE_WORD_THRESHOLD || 0.85;
const WAKE_WORD_LABEL = process.env.REACT_APP_WAKE_WORD_LABEL || "Class 2";
const COMMAND_TIMEOUT = Number(process.env.REACT_APP_COMMAND_TIMEOUT) || 7000;
const LS_KEY_ENABLED = process.env.REACT_APP_LS_KEY_ENABLED || "timi_enabled";

export const VoiceProvider = ({ children }) => {
  // ============ TOGGLE STATE ============
  const [isEnabled, setIsEnabled] = useState(() => {
    try { return localStorage.getItem(LS_KEY_ENABLED) === "true"; } catch { return false; }
  });
  const [showOnboarding, setShowOnboarding] = useState(false);
  const onboarding = useRef(false);
  useEffect(() => { onboarding.current = showOnboarding; }, [showOnboarding]);

  // ============ VOICE STATE ============
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [isListeningWake, setIsListeningWake] = useState(false);
  const [isListeningCommand, setIsListeningCommand] = useState(false);
  const [lastTranscript, setLastTranscript] = useState("");
  const [lastReply, setLastReply] = useState("");
  const [voiceError, setVoiceError] = useState(null);
  const [isThinking, setIsThinking] = useState(false);

  const [setupProgress, setSetupProgress] = useState(null);
  const audio = useRef(null);
  const player = useRef(null);
  const { user, updateUser } = useAuth();
  const userId = user?.id || user?._id;

  const unlock = useCallback(() => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    audio.current ||= new AudioCtx();
    audio.current.resume().catch(() => {});
    if (!player.current) {
      const el = new Audio("data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA");
      player.current = el;
      el.play().catch(() => {});
    }
  }, []);

  const toggleVoice = useCallback((value = !isEnabled) => {
    if (value) unlock();
    setIsEnabled(value);
    try {
      localStorage.setItem(LS_KEY_ENABLED, String(value));
      if (value && !localStorage.getItem("timi_onboarding_seen")) setShowOnboarding(true);
    } catch {}
  }, [isEnabled, unlock]);

  const dismissOnboarding = useCallback(() => {
    setShowOnboarding(false);
    try { localStorage.setItem("timi_onboarding_seen", "true"); } catch {}
  }, []);

  const showOnboardingAgain = useCallback(() => {
    setShowOnboarding(true);
  }, []);

  // ============ PHÁT ÂM THANH TING ============
  const playTing = useCallback(() => {
    try {
      const ctx = audio.current;
      if (ctx?.state !== "running") return;
      const playNote = (freq, start, dur) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.3, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.start(start);
        osc.stop(start + dur);
      };

      const now = ctx.currentTime;
      playNote(880, now, 0.15);
      playNote(1175, now + 0.12, 0.2);

    } catch (e) {
      console.warn("[Timi] Ting error:", e.message);
    }
  }, []);

  const navigate = useNavigate();
  const route = useRef(navigate);
  useEffect(() => { route.current = navigate; }, [navigate]);
  const showAccount = useRef(null);
  useEffect(() => { showAccount.current = fields => updateUser({ ...user, ...fields }); }, [user, updateUser]);

  useEffect(() => {
    if (!isEnabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    const session = { history: [], userId, onAccount: fields => showAccount.current(fields) };
    let rec, engine, busy = false, started = false, warmed = false, clearError;

    function report(err) {
      if (signal.aborted) return;
      const code = err.name === "Error" ? err.message : err.name;
      const message = {
        "not-allowed": "Hãy cho phép Timi sử dụng micro.",
        NotAllowedError: "Hãy cho phép Timi sử dụng micro.",
        NotFoundError: "Không tìm thấy micro.",
        "audio-capture": "Không thể thu âm từ micro.",
        unclear: "Em chưa nghe rõ, bạn gọi lại nhé.",
        "audio-locked": "Chạm vào trang để bật âm thanh.",
      }[code];
      setVoiceError(message || "Timi gặp lỗi. Hãy thử bật lại.");
      clearTimeout(clearError);
      if (rec) clearError = setTimeout(() => setVoiceError(null), 4500);
    }

    // Let the chime end before the microphone opens.
    async function cue() {
      playTing();
      await new Promise(resolve => setTimeout(resolve, 300));
      checkActive(signal);
    }

    async function hear(timeout, accept) {
      checkActive(signal);
      window.dispatchEvent(new CustomEvent("VOICE_CMD_DUCK_AUDIO"));
      setIsThinking(false);
      setLastTranscript("");
      setIsListeningCommand(true);
      // Film dialogue must not show up as the user's words.
      const preview = (text, paused) => {
        if (accept && !accept(text)) return;
        setLastTranscript(text);
        if (paused) startEarly(text, session, signal);
      };
      const text = await engine.listen(preview, timeout, async () => {
        window.dispatchEvent(new CustomEvent("VOICE_CMD_DUCK_AUDIO"));
        await cue();
      }, accept);
      checkActive(signal);
      return text;
    }

    async function command(text) {
      window.dispatchEvent(new CustomEvent("VOICE_CMD_RESTORE_AUDIO"));
      setLastTranscript(text);
      setIsListeningCommand(false);
      setIsThinking(true);
      let reply, first = "";
      const say = inTurn(player.current, signal);
      session.onWait = text => { say(text); };
      session.onSay = (text) => {
        first = text;
        say(text);
        setLastTranscript(text);
        setIsThinking(false);
      };
      try {
        reply = await runCommand(text, session, route.current, signal);
      } catch (err) {
        reply = err.isAxiosError || !err.message?.endsWith(".") ? "Timi chưa thực hiện được lệnh này." : err.message;
      }
      checkActive(signal);
      if (!reply) return false;
      session.history = [...session.history, { role: "user", content: text },
        { role: "assistant", content: reply }].slice(-6);
      setLastReply(reply);
      if (isDone(reply)) {
        await say("");
        await cue();
      } else {
        setLastTranscript(reply);
        setIsThinking(false);
        // The words of a comment draft stay on the screen and are never sent out.
        const words = session.pending?.content ? "Em đăng bình luận này nhé?" : reply;
        await say(words.startsWith(first) ? words.slice(first.length).trim() : words);
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      return Boolean(session.pending || reply.trim().endsWith("?"));
    }

    // The wake model cannot tell film dialogue from its name, so listen again while a film is audible.
    async function called() {
      const real = !isFilmAudible() || await engine.heardName();
      if (real && !busy && !onboarding.current && !signal.aborted) turn();
    }

    function stopWake() {
      engine?.unwatch();
      if (rec?.isListening()) return rec.stopListening().catch(() => {});
    }

    async function wake() {
      if (signal.aborted) return;
      const index = rec.wordLabels().indexOf(WAKE_WORD_LABEL);
      if (index < 0) throw Error("label");
      await rec.listen(({ scores }) => {
        if (busy || onboarding.current || signal.aborted) return;
        if (!warmed && isFilmAudible()) {
          warmed = true;
          engine.warm();
        }
        if (scores[index] > WAKE_WORD_THRESHOLD) called();
      }, { probabilityThreshold: 0.5, overlapFactor: 0.5, invokeCallbackOnNoiseAndUnknown: false });
      if (signal.aborted) return stopWake();
      // Share the wake model's microphone, iOS mutes the first one when a second is opened.
      engine.watch(rec.audioDataExtractor.stream);
      setIsListeningWake(true);
    }

    async function turn() {
      busy = true;
      setVoiceError(null);
      setIsListeningWake(false);
      window.dispatchEvent(new CustomEvent("VOICE_CMD_DUCK_AUDIO"));
      try {
        await stopWake();
        checkActive(signal);
        await cue();
        await converse(session, {
          listen: hear, respond: command, called: cue, audible: isFilmAudible, timeout: COMMAND_TIMEOUT,
        });
      } catch (e) {
        report(e);
      } finally {
        dropEarly(session);
        if (!signal.aborted) {
          window.dispatchEvent(new CustomEvent("VOICE_CMD_RESTORE_AUDIO"));
          setIsListeningCommand(false);
          setIsThinking(false);
          session.pending = null;
          setLastTranscript("");
          setLastReply("");
          await new Promise(resolve => setTimeout(resolve, 400));
          busy = false;
          wake().catch(report);
        }
      }
    }

    async function boot() {
      if (started || signal.aborted) return;
      unlock();
      if (!audio.current) throw Error("audio-locked");
      started = true;
      engine = createSpeech(audio.current, signal, setSetupProgress);
      await import("@tensorflow/tfjs");
      const speechCommands = await import("@tensorflow-models/speech-commands");
      checkActive(signal);
      const model = speechCommands.create("BROWSER_FFT", null, MODEL_URL + "model.json", MODEL_URL + "metadata.json");
      await Promise.all([model.ensureModelLoaded(), engine.prepare()]);
      checkActive(signal);
      rec = model;
      setIsModelLoaded(true);
      await wake();
    }
    const activate = () => boot().catch(report);
    if (audio.current || navigator.userActivation?.hasBeenActive) activate();
    else setVoiceError("Chạm vào trang để bật Timi.");
    const interact = () => {
      if (!started) {
        setVoiceError(null);
        activate();
      } else if (audio.current?.state === "suspended") unlock();
    };
    window.addEventListener("click", interact);
    window.addEventListener("keydown", interact);
    return () => {
      controller.abort();
      window.removeEventListener("click", interact);
      window.removeEventListener("keydown", interact);
      clearTimeout(clearError);
      stopWake();
      player.current?.pause();
      player.current = null;
      audio.current?.close().catch(() => {});
      audio.current = null;
      window.dispatchEvent(new CustomEvent("VOICE_CMD_RESTORE_AUDIO"));
      setSetupProgress(null);
      setIsModelLoaded(false);
      setIsListeningWake(false);
      setIsListeningCommand(false);
      setIsThinking(false);
      setVoiceError(null);
      setLastTranscript("");
      setLastReply("");
    };
  }, [isEnabled, unlock, playTing, userId]);

  // ============ CONTEXT VALUE ============
  return (
    <VoiceContext.Provider
      value={{
        isEnabled,
        isModelLoaded,
        setupProgress,
        isListeningWake,
        isListeningCommand,
        isThinking,
        lastTranscript,
        lastReply,
        voiceError,
        showOnboarding,
        toggleVoice,
        dismissOnboarding,
        showOnboardingAgain,
      }}
    >
      {children}
    </VoiceContext.Provider>
  );
};

export const useVoice = () => {
  const context = useContext(VoiceContext);
  if (!context) throw new Error("useVoice phải dùng trong VoiceProvider");
  return context;
};

export default VoiceContext;
