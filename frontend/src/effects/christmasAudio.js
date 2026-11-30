/**
 * Christmas sound. The music box is synthesised in JS; Santa's laugh and the sleigh bells are real
 * recordings in public/sounds/christmas (Pixabay Content License, free use, no attribution needed):
 *   santa-laugh.mp3  <- "Santa Claus Laugh" by Universfield, pixabay.com/sound-effects/people-santa-claus-laugh-252035/
 *   sleigh-bells.mp3 <- "Sleigh Bells Steady Shake Loop" by vadim_makes_sound,
 *                       pixabay.com/sound-effects/film-special-effects-sleigh-bells-steady-shake-loop-632056/
 *                       (two copies crossfaded into one 11 s take, so a pass never loops)
 * Everything is created on the first user gesture, because browsers keep audio locked until then.
 */

const TAU = Math.PI * 2;
const STORAGE_KEY = "cinephine:xmas-sound";
const REF_MIDI = 84; // music-box note is rendered at C6 and transposed with playbackRate

// Deterministic PRNG so every render (and the self-check test) is stable.
const rng = (seed) => {
  let s = (seed % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const normalize = (data, peak) => {
  let max = 0;
  for (let i = 0; i < data.length; i += 1) max = Math.max(max, Math.abs(data[i]));
  if (max > 0) for (let i = 0; i < data.length; i += 1) data[i] *= peak / max;
  return data;
};

// Damped sine added in place, with the decay done by multiplication instead of exp() per sample.
const addPartial = (out, sr, start, freq, amp, decayPerSec, phase = 0) => {
  const w = (TAU * freq) / sr;
  const k = Math.exp(-decayPerSec / sr);
  let env = amp;
  for (let i = start, n = 0; i < out.length && env > 1e-4 * amp; i += 1, n += 1) {
    out[i] += env * Math.sin(w * n + phase);
    env *= k;
  }
};

/** A music-box tine at C6: a pure tone with a soft octave and faint inharmonic shimmer. */
export function renderMusicBoxNote(sr) {
  const freq = 440 * 2 ** ((REF_MIDI - 69) / 12);
  const out = new Float32Array(Math.round(sr * 2.2));
  [[1, 1, 2.4], [2, 0.3, 3.6], [3.01, 0.1, 5.5], [4.17, 0.07, 8], [5.43, 0.04, 11]].forEach(([ratio, a, d]) => {
    addPartial(out, sr, 0, freq * ratio, a, d);
  });
  const attack = Math.round(sr * 0.003);
  for (let i = 0; i < attack; i += 1) out[i] *= i / attack;
  return normalize(out, 0.9);
}

/* ---------- Carols (public-domain melodies), as "note:beats" with | bar marks ---------- */

const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midiOf = (name) => {
  const [, letter, acc, oct] = /^([A-G])(#|b)?(\d)$/.exec(name);
  return 12 * (Number(oct) + 1) + STEP[letter] + (acc === "#" ? 1 : acc === "b" ? -1 : 0);
};
export const parseMelody = (text) => text.split(/\s+/).filter((t) => t && t !== "|").map((t) => {
  const [name, beats] = t.split(":");
  return [midiOf(name), Number(beats)];
});

// bass: [midi, beat] pairs; beat is counted from the first melody note.
export const CAROLS = [
  {
    name: "Jingle Bells",
    beat: 0.5,
    melody: parseMelody(`E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4 |
      F5:1 F5:1 F5:1.5 F5:.5 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | E5:1 D5:1 D5:1 E5:1 | D5:2 G5:2 |
      E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4 |
      F5:1 F5:1 F5:1.5 F5:.5 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | G5:1 G5:1 F5:1 D5:1 | C5:4`),
    bass: ["C3", "C3", "C3", "C3", "F3", "C3", "D3", "G3", "C3", "C3", "C3", "C3", "F3", "C3", "G3", "C3"]
      .flatMap((n, bar) => [[midiOf(n), bar * 4], [midiOf(n) + 7, bar * 4 + 2]]),
  },
  {
    name: "We Wish You a Merry Christmas",
    beat: 0.46,
    melody: parseMelody(`G4:1 | C5:1 C5:.5 D5:.5 C5:.5 B4:.5 | A4:1 A4:1 A4:1 | D5:1 D5:.5 E5:.5 D5:.5 C5:.5 |
      B4:1 G4:1 G4:1 | E5:1 E5:.5 F5:.5 E5:.5 D5:.5 | C5:1 A4:1 G4:.5 G4:.5 | A4:1 D5:1 B4:1 | C5:3`),
    bass: ["C3", "F3", "D3", "G3", "C3", "F3", "G3", "C3"].map((n, bar) => [midiOf(n), 1 + bar * 3]),
  },
  {
    name: "Silent Night",
    beat: 0.3,
    melody: parseMelody(`G4:1.5 A4:.5 G4:1 E4:3 | G4:1.5 A4:.5 G4:1 E4:3 | D5:2 D5:1 B4:3 | C5:2 C5:1 G4:3 |
      A4:2 A4:1 C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 E4:3 | A4:2 A4:1 C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 E4:3 |
      D5:2 D5:1 F5:1.5 D5:.5 B4:1 | C5:3 E5:3 | C5:1.5 G4:.5 E4:1 G4:1.5 F4:.5 D4:1 | C4:6`),
    bass: ["C3", "C3", "G3", "C3", "F3", "C3", "F3", "C3", "G3", "C3", "C3", "C3"]
      .map((n, bar) => [midiOf(n), bar * 6]).concat([[midiOf("G3"), 63]]),
  },
];

/* ---------- Player ---------- */

let ctx = null;
let buses = null;
let sounds = null;
let enabled = true;
try {
  enabled = localStorage.getItem(STORAGE_KEY) !== "off";
} catch (error) {
  enabled = true;
}
const live = { music: new Set(), sleigh: new Set() };
let musicTimer = null;
let carolIndex = Math.floor(Math.random() * CAROLS.length);

let blocked = false; // the watch page: no theme sound at all, whatever the toggle says

export const isSoundEnabled = () => enabled;
export const hasAudio = () => Boolean(ctx);

const impulse = (context) => {
  const len = Math.round(context.sampleRate * 2.2);
  const buffer = context.createBuffer(2, len, context.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    const rand = rng(ch + 5);
    for (let i = 0; i < len; i += 1) data[i] = (rand() * 2 - 1) * (1 - i / len) ** 3;
  }
  return buffer;
};

const toBuffer = (data) => {
  const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
  buffer.getChannelData(0).set(data);
  return buffer;
};

const build = () => {
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return false;
  ctx = new AudioCtor();
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);
  const reverb = ctx.createConvolver();
  reverb.buffer = impulse(ctx);
  reverb.connect(master);
  // Each bus feeds the room after its own volume, so the reverb follows the bus level.
  const bus = (level, wet) => {
    const node = ctx.createGain();
    node.gain.value = level;
    node.connect(master);
    const send = ctx.createGain();
    send.gain.value = wet;
    node.connect(send).connect(reverb);
    return node;
  };
  buses = { music: bus(0.16, 0.4), fx: bus(0.6, 0.3) };
  sounds = { note: toBuffer(renderMusicBoxNote(ctx.sampleRate)), laugh: null, bells: null };
  loadSample("santa-laugh.mp3", "laugh");
  loadSample("sleigh-bells.mp3", "bells");
  return true;
};

// The recordings stream in after the first gesture (about 160 KB); until then those sounds just skip.
const loadSample = (file, key) => {
  fetch(`${process.env.PUBLIC_URL || ""}/sounds/christmas/${file}`)
    .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((data) => ctx.decodeAudioData(data))
    .then((buffer) => {
      sounds[key] = buffer;
    })
    .catch((error) => console.warn(`[christmasAudio] ${file} unavailable:`, error.message));
};

/** Call from a user gesture: creates or resumes the AudioContext. */
export function unlockSound() {
  if (!ctx && !build()) return false;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return true;
}

const play = (buffer, { when = 0, offset = 0, rate = 1, gain = 1, pan = 0, bus = "fx", group = null }) => {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const level = ctx.createGain();
  level.gain.value = gain;
  let node = source.connect(level);
  if (pan && ctx.createStereoPanner) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    node = node.connect(panner);
  }
  node.connect(buses[bus]);
  source.start(Math.max(ctx.currentTime, when), offset);
  if (group) {
    group.add(source);
    source.onended = () => group.delete(source);
  }
  return source;
};

const stopGroup = (group) => {
  group.forEach((source) => {
    try {
      source.stop();
    } catch (error) {
      // already stopped
    }
  });
  group.clear();
};

const ready = () => enabled && !blocked && ctx && ctx.state === "running";
const noteRate = (midi) => 2 ** ((midi - REF_MIDI) / 12);
// Someone is watching a trailer with sound: the carols wait for the next round.
const mediaPlaying = () => [...document.querySelectorAll("video, audio")].some((m) => !m.paused && !m.muted && m.volume > 0);

function playCarol(carol) {
  const start = ctx.currentTime + 0.12;
  const rand = rng(Math.floor(start * 1000));
  let t = 0;
  carol.melody.forEach(([midi, beats]) => {
    play(sounds.note, {
      when: start + t * carol.beat + (rand() - 0.5) * 0.012,
      rate: noteRate(midi + 12),
      gain: 0.5 + rand() * 0.12,
      bus: "music",
      group: live.music,
    });
    t += beats;
  });
  carol.bass.forEach(([midi, beat]) => {
    play(sounds.note, { when: start + beat * carol.beat, rate: noteRate(midi + 24), gain: 0.26, bus: "music", group: live.music });
  });
  return t * carol.beat + 2;
}

/** Background carols: one song, a rest of 25-45 s, the next song, and so on. */
export function startMusic() {
  if (musicTimer || !enabled || blocked || !ctx) return;
  const next = () => {
    let wait = 6;
    if (ready() && !document.hidden && !mediaPlaying()) {
      wait = playCarol(CAROLS[carolIndex]) + 25 + Math.random() * 20;
      carolIndex = (carolIndex + 1) % CAROLS.length;
    }
    musicTimer = setTimeout(next, wait * 1000);
  };
  musicTimer = setTimeout(next, 1200);
}

export function stopMusic() {
  clearTimeout(musicTimer);
  musicTimer = null;
  stopGroup(live.music);
}

// Bells level over one pass (seconds from take-off): far, swelling to the moon, then away.
const sleighSwell = (flight, moonAt) => [[0, 0], [1.2, 0.3], [moonAt, 1], [moonAt + 2.4, 0.65], [flight - 0.4, 0.12], [flight, 0]];
const levelAt = (points, t) => {
  const i = points.findIndex(([at]) => at >= t);
  if (i <= 0) return i === 0 ? points[0][1] : points[points.length - 1][1];
  const [t0, v0] = points[i - 1];
  const [t1, v1] = points[i];
  return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
};

/**
 * Sleigh passing from left to right: the recorded bells swell towards the moon, pan across the
 * speakers and drop a touch in pitch as they leave (a small Doppler); Santa laughs over the moon.
 * `offset` joins a pass already under way (the footer scrolled into view mid-flight).
 */
export function playSleighPass({ flight, moonAt, offset = 0 }) {
  if (!ready()) return;
  stopGroup(live.sleigh);
  const now = ctx.currentTime + 0.05;
  const end = now + flight - offset;
  if (sounds.bells) {
    const source = ctx.createBufferSource();
    source.buffer = sounds.bells;
    const level = ctx.createGain();
    const points = sleighSwell(flight, moonAt);
    level.gain.setValueAtTime(levelAt(points, offset), now);
    points.filter(([at]) => at > offset).forEach(([at, v]) => level.gain.linearRampToValueAtTime(v, now + at - offset));
    source.playbackRate.setValueAtTime(1.025 - (0.05 * offset) / flight, now);
    source.playbackRate.linearRampToValueAtTime(0.975, end);
    let node = source.connect(level);
    if (ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(-0.85 + (1.7 * offset) / flight, now);
      panner.pan.linearRampToValueAtTime(0.85, end);
      node = node.connect(panner);
    }
    node.connect(buses.fx);
    source.start(now, Math.min(offset, sounds.bells.duration - 0.1));
    source.stop(end + 0.05);
    live.sleigh.add(source);
    source.onended = () => live.sleigh.delete(source);
  }
  if (sounds.laugh && offset < moonAt) {
    play(sounds.laugh, { when: now + moonAt - offset, gain: 0.7, pan: 0.05, group: live.sleigh });
  }
}

export const stopSleigh = () => stopGroup(live.sleigh);

/** Santa answering a click on the sleigh. */
export function playLaugh() {
  if (ready() && sounds.laugh) play(sounds.laugh, { gain: 0.7 });
}

/** A short music-box run, for clicks on the string lights. */
export function playChime() {
  if (!ready()) return;
  const now = ctx.currentTime;
  ["E5", "G5", "C6"].forEach((name, i) => {
    play(sounds.note, { when: now + i * 0.07, rate: noteRate(midiOf(name) + 12), gain: 0.32, bus: "music" });
  });
}

export function setSoundEnabled(value) {
  enabled = value;
  try {
    localStorage.setItem(STORAGE_KEY, value ? "on" : "off");
  } catch (error) {
    // private mode: the choice lasts for this page only
  }
  if (!value) {
    stopMusic();
    stopSleigh();
  }
}

/** Silence everything (and refuse new sounds) while blocked, e.g. on the watch page. */
export function setSoundBlocked(value) {
  blocked = value;
  if (value) {
    stopMusic();
    stopSleigh();
  }
}

export function suspendSound() {
  if (ctx && ctx.state === "running") ctx.suspend().catch(() => {});
}

export function resumeSound() {
  if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
}
