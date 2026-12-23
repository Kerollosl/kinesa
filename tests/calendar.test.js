import test from "node:test";
import assert from "node:assert/strict";
import {
  copticDate,
  formatCoptic,
  orthodoxPascha,
  churchSeason,
  nextFeast,
  feastCountdown,
  dayKey,
} from "../src/calendar.ts";

const d = (y, m, day) => new Date(y, m - 1, day);
const ymd = (date) => dayKey(date);

test("Gregorian dates convert to the Coptic calendar", () => {
  assert.equal(formatCoptic(copticDate(d(2025, 9, 11))), "1 Thout 1742 AM");
  assert.equal(formatCoptic(copticDate(d(2026, 1, 7))), "29 Kiahk 1742 AM");
  assert.equal(formatCoptic(copticDate(d(2026, 1, 19))), "11 Toba 1742 AM");
  assert.equal(formatCoptic(copticDate(d(2026, 11, 7))), "28 Paopi 1743 AM");
  // Coptic year 1739 began on 12 September 2022, before the Gregorian leap year 2024.
  assert.equal(formatCoptic(copticDate(d(2023, 9, 12))), "1 Thout 1740 AM");
  assert.equal(copticDate(d(2023, 9, 11)).monthName, "Nasie");
});

test("Orthodox Pascha matches published dates", () => {
  const known = {
    2023: "2023-04-16",
    2024: "2024-05-05",
    2025: "2025-04-20",
    2026: "2026-04-12",
    2027: "2027-05-02",
  };
  for (const [year, date] of Object.entries(known))
    assert.equal(ymd(orthodoxPascha(Number(year))), date);
});

test("church seasons and feasts follow the Coptic year", () => {
  assert.equal(
    churchSeason(d(2026, 4, 12)).feast.name,
    "Feast of the Resurrection",
  );
  assert.equal(churchSeason(d(2026, 2, 16)).season.name, "Great Lent");
  assert.equal(churchSeason(d(2026, 2, 2)).season.name, "Fast of Nineveh");
  assert.equal(churchSeason(d(2026, 4, 9)).season.name, "Holy Week");
  assert.equal(churchSeason(d(2026, 5, 1)).season.name, "The Holy Fifty Days");
  assert.equal(
    churchSeason(d(2026, 5, 21)).feast.name,
    "Feast of the Ascension",
  );
  assert.equal(churchSeason(d(2026, 6, 15)).season.name, "The Apostles' Fast");
  assert.equal(
    churchSeason(d(2026, 7, 12)).feast.name,
    "Feast of Saints Peter and Paul",
  );
  assert.equal(
    churchSeason(d(2026, 8, 10)).season.name,
    "The Fast of the Virgin Mary",
  );
  assert.equal(churchSeason(d(2026, 12, 1)).season.name, "The Nativity Fast");
  assert.equal(churchSeason(d(2027, 1, 7)).feast.name, "Feast of the Nativity");
  // 29 Kiahk fell on 8 January 2024, but the Nativity is kept on 7 January.
  assert.equal(churchSeason(d(2024, 1, 7)).feast.name, "Feast of the Nativity");
  assert.equal(churchSeason(d(2024, 1, 19)).feast.name, "Feast of Theophany");
  assert.equal(churchSeason(d(2026, 11, 25)).season.name, "The Nativity Fast");
  assert.equal(churchSeason(d(2027, 1, 6)).season.name, "The Nativity Fast");
  assert.equal(churchSeason(d(2026, 11, 24)).season, null);
  assert.equal(churchSeason(d(2026, 9, 11)).feast.name, "Nayrouz");
  const quiet = churchSeason(d(2026, 11, 7));
  assert.equal(quiet.feast, null);
  assert.equal(quiet.season, null);
});

test("the next fixed feast is counted in days", () => {
  const next = nextFeast(d(2026, 11, 7));
  assert.equal(next.name, "Feast of the Nativity");
  assert.equal(ymd(next.date), "2027-01-07");
  assert.equal(next.days, 61);
});

test("the next feast is found across the turn of the Gregorian and Coptic years", () => {
  // The year after 2026 is not a leap year: 366 days on skips 7 January 2027.
  const nativity = nextFeast(d(2026, 12, 31));
  assert.equal(nativity.name, "Feast of the Nativity");
  assert.equal(ymd(nativity.date), "2027-01-07");
  assert.equal(nativity.days, 7);
  // 6 Nasie 1743, the leap day before Nayrouz.
  const nayrouz = nextFeast(d(2027, 9, 11));
  assert.equal(nayrouz.name, "Nayrouz");
  assert.equal(ymd(nayrouz.date), "2027-09-12");
  assert.equal(nayrouz.days, 1);
  // Day by day for ten years: the countdown falls by one until the feast.
  for (
    let day = d(2023, 1, 1);
    day < d(2033, 1, 1);
    day = d(day.getFullYear(), day.getMonth() + 1, day.getDate() + 1)
  ) {
    const next = nextFeast(day);
    const tomorrow = d(
      day.getFullYear(),
      day.getMonth() + 1,
      day.getDate() + 1,
    );
    assert.ok(next.days >= 1, ymd(day));
    if (next.days === 1)
      assert.equal(churchSeason(tomorrow).feast?.name, next.name, ymd(day));
    else
      assert.deepEqual(
        [nextFeast(tomorrow).name, nextFeast(tomorrow).days],
        [next.name, next.days - 1],
        ymd(day),
      );
  }
});

test("a feast one day away reads as tomorrow", () => {
  assert.equal(
    feastCountdown({ name: "Nayrouz", days: 1 }),
    "Nayrouz tomorrow",
  );
  assert.equal(
    feastCountdown({ name: "Nayrouz", days: 12 }),
    "Nayrouz in 12 days",
  );
});
