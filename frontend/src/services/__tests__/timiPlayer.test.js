import { chooseEpisode } from "../timiPlayer";

test("episode checks use actual variants, never the default fallback episode", () => {
  const player = { change: jest.fn(), context: { current_episode: 1, audio_type: "vietsub" },
    episodes: [{ episode: 1, audioType: "vietsub" }, { episode: 2, audioType: "long-tieng" }] };
  expect(chooseEpisode(player,"NEXT_EPISODE",{})).toEqual({ target:2,voice:"long-tieng" });
  expect(() => chooseEpisode(player,"CHANGE_AUDIO",{audio_type:"long-tieng"})).toThrow();
  expect(() => chooseEpisode(player,"CHANGE_EPISODE",{episode_number:100})).toThrow();
});
