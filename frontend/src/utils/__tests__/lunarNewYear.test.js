import { tetLeaf } from "../lunarNewYear";

const at = (iso) => Date.parse(`${iso}+07:00`);

test("the leaf counts Vietnam's days down to Tết, then up through the first month", () => {
  expect(tetLeaf(at("2027-01-01T00:00:00"))).toEqual({ name: "Đinh Mùi 2027", daysLeft: 36, day: 0 });
  expect(tetLeaf(at("2027-01-01T23:59:00")).daysLeft).toBe(36);
  expect(tetLeaf(at("2027-02-05T23:00:00")).daysLeft).toBe(1);
  expect(tetLeaf(at("2027-02-06T00:00:00"))).toEqual({ name: "Đinh Mùi 2027", daysLeft: 0, day: 1 });
  expect(tetLeaf(at("2027-02-08T12:00:00")).day).toBe(3);
  expect(tetLeaf(at("2027-05-01T12:00:00"))).toBeNull();
});
