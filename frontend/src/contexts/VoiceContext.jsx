import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import http from "../lib/axios";

import { createSpeech } from "services/timiSpeech";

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

  // ============ VOICE STATE ============
  const [isModelLoaded, setIsModelLoaded] = useState(false);
  const [isListeningWake, setIsListeningWake] = useState(false);
  const [isListeningCommand, setIsListeningCommand] = useState(false);
  const [lastTranscript, setLastTranscript] = useState("");
  const [voiceError, setVoiceError] = useState(null);
  const [isThinking, setIsThinking] = useState(false);

  const [setupProgress, setSetupProgress] = useState(null);
  const audio = useRef(null);
  const player = useRef(null);
  const history = useRef([]);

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

  const executeCommands = useCallback((data) => {
    if (data.success && data.commands && data.commands.length > 0) {
      for (const cmd of data.commands) {
        if (cmd.action === "VOICE_CMD_NAVIGATE") {
          const dest = cmd.payload?.destination;
          const query = cmd.payload?.search_query;
          if (dest === "HOME") window.location.href = "/";
          else if (dest === "SEARCH" && query) window.location.href = `/search?q=${encodeURIComponent(query)}`;
          else if (dest === "SEARCH") window.location.href = "/search";
          else if (dest === "PROFILE") window.location.href = "/account";
        } else if (cmd.action === "VOICE_CMD_NAVIGATE_TO_WATCH") {
          const { id, ep, audio } = cmd.payload || {};
          if (id) {
            let url = `/watch/${id}`;
            const params = [];
            if (ep) params.push(`ep=${ep}`);
            if (audio) params.push(`audio=${encodeURIComponent(audio)}`);
            if (params.length > 0) url += '?' + params.join('&');
            window.location.href = url;
          }
        } else if (cmd.action === "VOICE_CMD_SEEK_TO") {
          const targetTime = cmd.payload?.time;
          if (targetTime !== undefined) {
            const v = document.querySelector("video");
            if (v) v.currentTime = targetTime;
          }
        } else if (cmd.action === "VOICE_CMD_SCROLL") {
          const direction = cmd.payload?.direction;
          const scrollAmount = window.innerHeight * 0.7;
          if (direction === "UP") window.scrollBy({ top: -scrollAmount, behavior: "smooth" });
          else if (direction === "DOWN") window.scrollBy({ top: scrollAmount, behavior: "smooth" });
        } else if (cmd.action === "VOICE_CMD_REFRESH_DATA") {
          setTimeout(() => window.location.reload(), 2000);
        } else if (cmd.action === "VOICE_CMD_CHANGE_EPISODE") {
          window.dispatchEvent(new CustomEvent("VOICE_CMD_CHANGE_EPISODE", { detail: { episode_number: cmd.payload?.episode_number } }));
        } else if (cmd.action === "VOICE_CMD_CHANGE_AUDIO") {
          window.dispatchEvent(new CustomEvent("VOICE_CMD_CHANGE_AUDIO", { detail: { audio_type: cmd.payload?.audio_type } }));
        } else if (cmd.action === "VOICE_CMD_MAX_VOLUME") {
          window.dispatchEvent(new CustomEvent("VOICE_CMD_MAX_VOLUME"));
        } else if (cmd.action === "VOICE_CMD_NEXT_EPISODE") {
          window.dispatchEvent(new CustomEvent("VOICE_CMD_NEXT_EP"));
        } else if (cmd.action === "VOICE_CMD_PREV_EPISODE") {
          window.dispatchEvent(new CustomEvent("VOICE_CMD_PREV_EP"));
        } else if (cmd.payload) {
          window.dispatchEvent(new CustomEvent(cmd.action, { detail: cmd.payload }));
        } else {
          window.dispatchEvent(new CustomEvent(cmd.action));
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!isEnabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    let rec, engine, busy = false, started = false, clearError;

    function report(err) {
      if (signal.aborted) return;
      const code = err.name === "Error" ? err.message : err.name;
      const message = {
        "not-allowed": "Hãy cho phép Timi sử dụng micro.",
        NotAllowedError: "Hãy cho phép Timi sử dụng micro.",
        NotFoundError: "Không tìm thấy micro.",
        "audio-capture": "Không thể thu âm từ micro.",
        "no-speech": "Em chưa nghe rõ, bạn gọi lại nhé.",
        "audio-locked": "Chạm vào trang để bật âm thanh.",
      }[code];
      setVoiceError(message || "Timi gặp lỗi. Hãy thử bật lại.");
      clearTimeout(clearError);
      if (rec) clearError = setTimeout(() => setVoiceError(null), 4500);
    }

    async function command(text) {
      const video = document.querySelector("video");
      const context = {
        current_path: window.location.pathname,
        is_video_playing: Boolean(video),
        video_duration: Math.floor(video?.duration) || null,
      };
      const { data } = await http.post("/ai/command", {
        transcript: text, context, history: history.current,
      }, { signal, timeout: 30000, meta: { requiresAuth: true } });
      signal.throwIfAborted();
      executeCommands(data);
      const { reply, audioUrl } = data;
      if (!reply) return;
      history.current = [...history.current, { role: "user", content: text },
        { role: "assistant", content: reply }].slice(-6);
      setLastTranscript(reply);
      if (audioUrl && player.current) {
        player.current.src = audioUrl;
        try { await player.current.play(); return; } catch {}
      }
      if (window.speechSynthesis && !signal.aborted) {
        const utterance = new SpeechSynthesisUtterance(reply);
        utterance.lang = "vi-VN";
        window.speechSynthesis.speak(utterance);
      }
    }

    function stopWake() {
      if (rec?.isListening()) return rec.stopListening().catch(() => {});
    }

    async function wake() {
      if (signal.aborted) return;
      const index = rec.wordLabels().indexOf(WAKE_WORD_LABEL);
      if (index < 0) throw Error("label");
      await rec.listen(({ scores }) => {
        if (!busy && !signal.aborted && scores[index] > WAKE_WORD_THRESHOLD) turn();
      }, { probabilityThreshold: 0.5, overlapFactor: 0.5, invokeCallbackOnNoiseAndUnknown: false });
      if (signal.aborted) return stopWake();
      setIsListeningWake(true);
    }

    async function turn() {
      busy = true;
      setVoiceError(null);
      setIsListeningWake(false);
      window.dispatchEvent(new CustomEvent("VOICE_CMD_DUCK_AUDIO"));
      try {
        await stopWake();
        signal.throwIfAborted();
        playTing();
        await new Promise(resolve => setTimeout(resolve, 300));
        signal.throwIfAborted();
        setIsListeningCommand(true);
        const text = await engine.listen(setLastTranscript, COMMAND_TIMEOUT, () => {
          setIsListeningCommand(false);
          setIsThinking(true);
        });
        signal.throwIfAborted();
        setIsListeningCommand(false);
        if (text) {
          setIsThinking(true);
          await command(text);
        }
      } catch (e) {
        report(e);
      } finally {
        if (!signal.aborted) {
          window.dispatchEvent(new CustomEvent("VOICE_CMD_RESTORE_AUDIO"));
          setIsListeningCommand(false);
          setIsThinking(false);
          setLastTranscript("");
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
      signal.throwIfAborted();
      const model = speechCommands.create("BROWSER_FFT", null, MODEL_URL + "model.json", MODEL_URL + "metadata.json");
      await Promise.all([model.ensureModelLoaded(), engine.prepare()]);
      signal.throwIfAborted();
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
      window.speechSynthesis?.cancel();
      window.dispatchEvent(new CustomEvent("VOICE_CMD_RESTORE_AUDIO"));
      setSetupProgress(null);
      setIsModelLoaded(false);
      setIsListeningWake(false);
      setIsListeningCommand(false);
      setIsThinking(false);
      setVoiceError(null);
      setLastTranscript("");
      history.current = [];
    };
  }, [isEnabled, unlock, playTing, executeCommands]);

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
