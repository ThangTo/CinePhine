import { fireEvent, render, screen } from "@testing-library/react";
import { statsAPI } from "services/admin.service";
import TrendingRanking from "../TrendingRanking";

jest.mock("services/admin.service", () => ({ statsAPI: { getTrendingMovies: jest.fn() } }));
jest.mock("components/common/LazySection", () => ({ useSectionVisible: () => true }));

it("shows the original poster when the resizing service refuses it", async () => {
  const poster = "https://phimimg.com/a-poster.webp";
  const item = { movieId: "1", name: "Tiêu Nhân", poster, totalViews: 1, uniqueViewers: 1, totalMinutes: 5 };
  statsAPI.getTrendingMovies.mockResolvedValue({ data: [item], totalPages: 1 });
  render(<TrendingRanking />);
  fireEvent.error(await screen.findByRole("img", { name: "Tiêu Nhân" }));
  expect((await screen.findByRole("img", { name: "Tiêu Nhân" })).getAttribute("src")).toBe(poster);
});
