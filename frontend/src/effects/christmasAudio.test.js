import { CAROLS, parseMelody, renderMusicBoxNote } from "./christmasAudio";

const SR = 22050;
const peak = (data) => data.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
const rms = (data, from, to) => {
  let sum = 0;
  for (let i = from; i < to; i += 1) sum += data[i] * data[i];
  return Math.sqrt(sum / (to - from));
};

test("the music-box note is finite, normalised and rings out to silence", () => {
  const note = renderMusicBoxNote(SR);
  expect(note.every(Number.isFinite)).toBe(true);
  expect(peak(note)).toBeCloseTo(0.9, 5);
  expect(rms(note, note.length - Math.round(SR * 0.02), note.length)).toBeLessThan(0.02);
});

test("carols are transcribed in whole bars", () => {
  const beats = (carol) => carol.melody.reduce((sum, [, b]) => sum + b, 0);
  const [jingle, wish, silent] = CAROLS;
  expect(beats(jingle)).toBe(16 * 4);
  expect(beats(wish)).toBe(1 + 8 * 3); // pickup + 8 bars of 3/4
  expect(beats(silent)).toBe(12 * 6); // 12 bars of 6/8, counted in eighths
  CAROLS.forEach((carol) => {
    const length = beats(carol);
    carol.bass.forEach(([midi, at]) => {
      expect(at).toBeLessThan(length);
      expect(midi).toBeGreaterThanOrEqual(36);
    });
  });
  expect(parseMelody("C4:1 | A4:.5 F#5:2")).toEqual([[60, 1], [69, 0.5], [78, 2]]);
});
