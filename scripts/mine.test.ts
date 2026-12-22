import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sampleCsv } from "../data/sample.ts";
import { fetchAppStore, parseAppId } from "../lib/appstore.ts";
import { askPrompt, mine, toMarkdown } from "../lib/mine.ts";
import { parseCsv, parseReviews, toDate, toRating } from "../lib/parse.ts";
import { THEMES } from "../lib/themes.ts";

const review = (text: string, rating: number | null = 1, date: string | null = null) => ({ text, rating, date });
const pains = (...texts: string[]) => mine(texts.map((t) => review(t))).pains.map((p) => p.id);

test("the sample app: ranking, trend and the phrase no theme covers", () => {
  const { reviews } = parseReviews(sampleCsv);
  const report = mine(reviews);
  assert.equal(report.total, 86);
  assert.equal(report.unhappy, 66);
  assert.ok(report.pains.every((p, i, all) => !i || p.count <= all[i - 1].count));
  assert.ok(report.phrases.some((p) => p.text === "joint account"));
});

test("every quote is word for word from a review", () => {
  const { reviews } = parseReviews(sampleCsv);
  for (const pain of mine(reviews).pains) for (const q of pain.quotes) assert.ok(reviews.some((r) => r.text.includes(q.text.replaceAll("…", ""))), q.text);
});

test("a long review is cut to a readable quote that still shows the problem", () => {
  const [pain] = mine([review(`${"filler words here ".repeat(20)}and then it crashes on launch ${"more words again ".repeat(20)}`)]).pains;
  assert.match(pain.quotes[0].text, /crashes/);
  assert.ok(pain.quotes[0].text.length < 185);
});

test("each review counts once per pain", () => {
  assert.equal(mine([review("Crashes. Crashes again. Froze too.")]).pains[0].count, 1);
});

test("praise in an unhappy review isn't a complaint", () => {
  assert.deepEqual(pains("No ads and never crashes, just boring."), []);
  assert.deepEqual(pains("Too many ads."), ["ads"]);
});

test("happy reviews don't count", () => {
  const report = mine([review("Used to crash, now great", 5), review("Crashes", 1)]);
  assert.equal(report.unhappy, 1);
  assert.equal(report.pains[0].count, 1);
});

test("without stars, complaints are found by wording and the report says so", () => {
  const report = mine([review("Love it", null), review("It won't open", null)]);
  assert.equal(report.unhappy, 1);
  assert.match(report.notes.join(" "), /No star ratings/);
});

test("trends need 30 dated reviews on each side", () => {
  const day = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
  const list = Array.from({ length: 80 }, (_, i) => review(i < 40 ? "Too expensive" : "Crashes", 1, day(i)));
  const report = mine(list);
  assert.equal(report.pains.find((p) => p.id === "crash")!.trend, 100);
  assert.equal(report.pains.find((p) => p.id === "price")!.trend, -100);
  assert.equal(mine(list.slice(0, 50)).pains[0].trend, null);
});

test("a theme per kind of problem", () => {
  const examples: Record<string, string> = {
    crash: "It won't open", broken: "Does not work", update: "Terrible since the last update", removed: "You took away the camera view", slow: "It's so laggy", price: "Not worth it", billing: "I want a refund",
    ads: "Pop-ups everywhere", support: "They never replied", login: "Can't sign in", sync: "Lost all my notes", hard: "Not very intuitive", missing: "I wish it had folders",
    battery: "Drains my battery", notify: "Too many notifications", privacy: "Wants my location", delivery: "My order never arrived", quality: "Fell apart in a week", fit: "Runs small",
  };
  assert.deepEqual(Object.keys(examples).sort(), THEMES.map((t) => t.id).sort());
  for (const [id, text] of Object.entries(examples)) assert.ok(pains(text).includes(id), `${id}: ${text}`);
});

test("update complaints in plain words", () => {
  for (const text of ["New app update is terrible.", "Hate the new version.", "Roll back the update.", "Worst update ever.", "The redesign really messed up the app.", "New App is the Worst.", "Please bring back the old design!", "Bring back the last version please!"]) assert.ok(pains(text).includes("update"), text);
  for (const text of ["I just got the new version.", "Please update the schedule.", "Slow updates during the race."]) assert.ok(!pains(text).includes("update"), text);
});

test("being signed out is a login problem", () => {
  for (const text of ["It keeps signing me out", "Logs me out daily", "Constant logouts"]) assert.ok(pains(text).includes("login"), text);
});

test("asking for a feature back isn't asking for the old version", () => {
  assert.deepEqual(pains("Bring back the in-car cameras."), ["removed"]);
  assert.deepEqual(pains("Bring back the previous version."), ["update"]);
});

test("reads CSV with quotes, line breaks, other separators and other column names", () => {
  assert.deepEqual(parseCsv('a,b\r\n"x, ""y""\nz",2\r\n'), [["a", "b"], ['x, "y"\nz', "2"]]);
  const { reviews } = parseReviews("\uFEFFTitle;Star Rating;Review Text;Date\nBad;2 stars;It broke;2026-05-04T10:00:00Z\n");
  assert.deepEqual(reviews, [{ text: "Bad. It broke", rating: 2, date: "2026-05-04" }]);
});

test("reads plain text and JSON", () => {
  assert.deepEqual(parseReviews("1 star: Broke\n★★★★☆ Nice\nJust text").reviews.map((r) => [r.rating, r.text]), [[1, "Broke"], [4, "Nice"], [null, "Just text"]]);
  assert.equal(parseReviews('[{"review":"Bad","rating":1}]').reviews[0].rating, 1);
  assert.throws(() => parseReviews(" "), /Add some reviews/);
  assert.throws(() => parseReviews("rating,name\n1,Bob"), /review text/);
});

test("ratings and dates aren't guessed", () => {
  assert.deepEqual([toRating("4/5"), toRating("8"), toRating("great"), toRating("")], [4, null, null, null]);
  assert.deepEqual([toDate("03/04/2026"), toDate("25/12/2026")?.length ?? null, toDate("Nov 3, 2026"), toDate("nope")], [null, null, "2026-11-03", null]);
});

test("App Store links", () => {
  assert.deepEqual(parseAppId("https://apps.apple.com/gb/app/some-app/id123456789?l=en"), { id: "123456789", country: "gb" });
  assert.deepEqual(parseAppId("123456789"), { id: "123456789", country: "us" });
  assert.equal(parseAppId("https://example.com/id123456789"), null);
});

const page = (n: number, from: number) => ({ feed: { entry: Array.from({ length: n }, (_, i) => ({ id: { label: String(from + i) }, "im:rating": { label: "1" }, title: { label: "Bad" }, content: { label: `Crashes ${from + i}` }, updated: { label: "2026-12-01T08:00:00-07:00" } })) } });

test("Apple's feed: tries other spellings, stops at a short page, reports gaps", async () => {
  const calls: string[] = [];
  const result = await fetchAppStore("123456789", "us", async (url) => {
    calls.push(url);
    const n = Number(url.match(/page=(\d+)/)?.[1]);
    const body = url.includes("lookup") ? { results: [{ trackName: "Demo" }] }
      : n === 1 ? (url.includes("?cc=") ? page(50, 0) : { feed: {} }) // empty at the first address
      : n === 2 ? { feed: {} } // empty everywhere
      : n === 3 ? page(50, 100)
      : page(12, 150);
    return { ok: true, json: async () => body };
  });
  assert.equal(result.name, "Demo");
  assert.equal(result.reviews.length, 112);
  assert.deepEqual(result.missing, [2]);
  assert.ok(!calls.slice(11).some((u) => u.includes("page=5"))); // nothing past the short page after the first round
});

test("Apple's feed: a fully empty feed is an error, not zero complaints", async () => {
  await assert.rejects(fetchAppStore("123456789", "us", async () => ({ ok: true, json: async () => ({ feed: {} }) })), /came back empty/);
});

test("Apple's feed: empty early pages don't end the search", async () => {
  const result = await fetchAppStore("123456789", "us", async (url) => ({ ok: true, json: async () => (url.includes("page=9/") ? page(50, 0) : { feed: {} }) }));
  assert.equal(result.reviews.length, 50);
  assert.deepEqual(result.missing, [1, 2, 3, 4, 5, 6, 7, 8, 10]);
});

test("the report and the survey prompt", () => {
  const report = mine(parseReviews(sampleCsv).reviews);
  assert.match(toMarkdown(report, "Pocketfern"), /# Top complaints: Pocketfern/);
  const prompt = askPrompt(report);
  assert.match(prompt, /real people/);
  for (const pain of report.pains) for (const q of pain.quotes) assert.ok(!prompt.includes(q.text));
});

test("sample.csv and sample.ts match", () => {
  assert.equal(readFileSync(new URL("../data/sample.csv", import.meta.url), "utf8"), sampleCsv);
});

test("a blocked network is not reported as an empty feed", async () => {
  await assert.rejects(fetchAppStore("123456789", "us", async () => { throw new Error("offline"); }), /Couldn't reach Apple/);
  await assert.rejects(fetchAppStore("123456789", "us", async () => ({ ok: true, json: async () => ({ feed: {} }) })), /came back empty/);
});
