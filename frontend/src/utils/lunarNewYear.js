// First moment of each lunar year in Vietnam (UTC+7). Written out because the browser's Chinese
// calendar is a day off for 2027, when the new moon falls an hour before midnight.
export const NEW_YEARS = [
  { at: Date.parse("2027-02-06T00:00:00+07:00"), name: "Đinh Mùi 2027" },
  { at: Date.parse("2028-01-26T00:00:00+07:00"), name: "Mậu Thân 2028" },
  { at: Date.parse("2029-02-13T00:00:00+07:00"), name: "Kỷ Dậu 2029" },
];

const DAY_MS = 86400e3;

/** The new year people are wishing each other for: from two months before it until a month after. */
export const greetingYear = (now) => NEW_YEARS.find(({ at }) => now > at - 60 * DAY_MS && now < at + 30 * DAY_MS);

/** What today's calendar leaf says: days left until the new year, or which day of its first month it is. */
export const tetLeaf = (now) => {
  const year = greetingYear(now);
  if (!year) return null;
  const daysLeft = Math.max(0, Math.ceil((year.at - now) / DAY_MS));
  return { name: year.name, daysLeft, day: daysLeft ? 0 : Math.floor((now - year.at) / DAY_MS) + 1 };
};
