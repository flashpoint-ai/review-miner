import { COMPLAINT, PRAISE, THEMES, type Theme } from "./themes.ts";
import type { Pain, Report, Review } from "./types.ts";

const STOP = new Set("a about after again all also am an and any app are as at back be because been before being but by can cannot could did do does doing done down each even ever every few for from get gets getting give go going good got great had has have having he her here him his how i if im in into is it its ive just like ll look made make many me more most much my need new no not nothing now of off on one only or other our out over own please product put re really s same see she should so some star stars still such t than that thats the their them then there these they thing things this those through time times to too try trying two under until up us use used using ve very want was way we well were what when where which while who why will with without work works would year years you your day days don doesn didn won isn wasn aren couldn wouldn dont doesnt didnt wont cant isnt wasnt am pm lot since fix love nice best amazing worst bad terrible awful horrible".split(" "));

const tidy = (text: string) => text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, " ").trim();
const sentences = (text: string) => tidy(text).split(/(?<=[.!?])\s+|\s+[•]\s+/).filter(Boolean);
const average = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

export function isUnhappy(review: Review): boolean {
  return review.rating === null ? COMPLAINT.test(tidy(review.text)) : review.rating <= 3;
}

/** The best sentence to quote: a full thought, not too long. Always word for word from the review. */
function quoteFrom(review: Review, match: RegExp): string {
  const hits = sentences(review.text).filter((s) => match.test(s.replace(PRAISE, " ")));
  const best = hits.sort((a, b) => score(b) - score(a))[0] ?? tidy(review.text);
  if (best.length <= 180) return best;
  const at = best.search(match);
  const start = at > 90 ? best.indexOf(" ", at - 80) + 1 : 0;
  const end = best.lastIndexOf(" ", start + 170);
  return `${start ? "…" : ""}${best.slice(start, end > start ? end : start + 170)}${end < best.length ? "…" : ""}`;
}
const score = (s: string) => -Math.abs(s.length - 85);

export function mine(reviews: Review[], { themes = THEMES, notes = [] }: { themes?: Theme[]; notes?: string[] } = {}): Report {
  const unhappy = reviews.filter(isUnhappy);
  const dates = reviews.flatMap((r) => r.date ?? []).sort();
  const dated = unhappy.filter((r) => r.date).sort((a, b) => a.date!.localeCompare(b.date!));
  const middle = dated[Math.floor(dated.length / 2)]?.date ?? null;
  const older = dated.filter((r) => r.date! < middle!);
  const newer = dated.filter((r) => r.date! >= middle!);
  const canTrend = older.length >= 30 && newer.length >= 30;

  const matched = new Set<Review>();
  const pains: Pain[] = [];
  for (const theme of themes) {
    const hits = unhappy.filter((r) => sentences(r.text).some((s) => theme.match.test(s.replace(PRAISE, " "))));
    if (!hits.length) continue;
    hits.forEach((r) => matched.add(r));
    const inside = new Set(hits);
    const shareOf = (list: Review[]) => list.filter((r) => inside.has(r)).length / list.length;
    const quotes = new Map<string, Pain["quotes"][number]>();
    for (const r of [...hits].sort((a, b) => (a.rating ?? 3) - (b.rating ?? 3) || (b.date ?? "").localeCompare(a.date ?? ""))) {
      const text = quoteFrom(r, theme.match);
      if (text.length >= 25 || hits.length < 6) quotes.set(text.toLowerCase(), { text, rating: r.rating, date: r.date });
      if (quotes.size >= 12) break;
    }
    pains.push({
      id: theme.id,
      label: theme.label,
      count: hits.length,
      share: hits.length / unhappy.length,
      stars: average(hits.flatMap((r) => r.rating ?? [])),
      trend: canTrend ? Math.round((shareOf(newer) - shareOf(older)) * 100) || 0 : null,
      quotes: [...quotes.values()].sort((a, b) => score(b.text) - score(a.text)).slice(0, 4),
    });
  }
  pains.sort((a, b) => b.count - a.count || (a.stars ?? 3) - (b.stars ?? 3));

  const unsorted = unhappy.filter((r) => !matched.has(r));
  const all = [...notes];
  if (unhappy.length && unhappy.length < 30) all.push(`Only ${unhappy.length} unhappy reviews. Treat the order as a hint.`);
  if (reviews.every((r) => r.rating === null)) all.push("No star ratings, so complaints were found by wording. That misses some.");

  return {
    total: reviews.length,
    unhappy: unhappy.length,
    stars: average(reviews.flatMap((r) => r.rating ?? [])),
    from: dates[0] ?? null,
    to: dates.at(-1) ?? null,
    pains,
    phrases: standouts(unhappy, reviews.filter((r) => !isUnhappy(r)), themes),
    unsorted: unsorted.length,
    notes: all,
  };
}

/** Two-word phrases that show up far more in unhappy reviews than happy ones, outside every theme. */
function standouts(unhappy: Review[], happy: Review[], themes: Theme[]): Report["phrases"] {
  const count = (list: Review[]) => {
    const seen = new Map<string, Review[]>();
    for (const r of list) {
      const mineHere = new Set<string>();
      for (const s of sentences(r.text)) {
        const words = s.toLowerCase().replaceAll("'", "").split(/[^a-z0-9]+/);
        for (let i = 0; i + 1 < words.length; i++) {
          const [a, b] = [words[i], words[i + 1]];
          if (a.length > 2 && b.length > 2 && a !== b && !STOP.has(a) && !STOP.has(b) && !/^\d+$/.test(a + b)) mineHere.add(`${a} ${b}`);
        }
      }
      for (const phrase of mineHere) seen.set(phrase, [...(seen.get(phrase) ?? []), r]);
    }
    return seen;
  };
  const inHappy = count(happy);
  const least = Math.max(3, Math.ceil(unhappy.length * 0.01));
  const rate = (n: number, total: number) => (n + 0.5) / (total + 1);
  const picked: Report["phrases"] = [];
  const candidates = [...count(unhappy)]
    .filter(([phrase, list]) => list.length >= least && !themes.some((t) => t.match.test(phrase)) && rate(list.length, unhappy.length) >= 2 * rate(inHappy.get(phrase)?.length ?? 0, happy.length))
    .sort((a, b) => b[1].length - a[1].length);
  for (const [phrase, list] of candidates) {
    if (picked.some((p) => p.text.split(" ").some((w) => phrase.split(" ").includes(w)))) continue;
    const [a, b] = phrase.split(" ");
    picked.push({ text: phrase, count: list.length, quote: quoteFrom(list[0], new RegExp(`${a}\\W+${b}`, "i")) });
    if (picked.length === 6) break;
  }
  return picked;
}

export function toMarkdown(report: Report, name = "your reviews"): string {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const lines = [
    `# Top complaints: ${name}`,
    "",
    `${report.unhappy} unhappy reviews out of ${report.total}${report.from ? `, ${report.from} to ${report.to}` : ""}.`,
    "",
    "| Pain | Unhappy reviews | Share | Trend |",
    "| --- | --- | --- | --- |",
    ...report.pains.map((p) => `| ${p.label} | ${p.count} | ${pct(p.share)} | ${p.trend === null ? "" : p.trend > 0 ? `up ${p.trend} pts` : p.trend < 0 ? `down ${-p.trend} pts` : "flat"} |`),
    "",
    ...report.pains.slice(0, 5).flatMap((p) => [`## ${p.label}`, "", ...p.quotes.slice(0, 3).map((q) => `> ${q.text}${q.rating ? ` (${q.rating} stars)` : ""}\n`)]),
    ...(report.phrases.length ? ["## Also coming up", "", ...report.phrases.map((p) => `- **${p.text}** (${p.count}): "${p.quote}"`), ""] : []),
    "Reviews show what bothers people who write reviews. They don't show how many customers feel the same way.",
  ];
  return lines.join("\n") + "\n";
}

/** What to paste into an agent that has the Flashpoint MCP. No review text goes in it. */
export function askPrompt(report: Report, themes: Theme[] = THEMES, audience = "[describe your customers, e.g. US adults who used a budgeting app in the last 3 months]"): string {
  const top = report.pains.slice(0, 6).flatMap((p) => themes.find((t) => t.id === p.id)?.survey ?? p.label);
  return `Use the Flashpoint MCP to find out how many real customers have each of these problems. They came from reviews, which only show what people who write reviews think.

Who to ask: ${audience}

Problems to size:
${top.map((t) => `- ${t}`).join("\n")}

1. Draft a survey of 5 minutes or less with tool_survey. First ask an open question: what's the most annoying thing about it? Then, for each problem: has it happened to you in the last 3 months, and how much did it matter? Shuffle the order. End with: which one would make you leave?
2. Show me the questions and fix what I flag.
3. Get a price for 200 real people with panel, action "recruit". Do not use synthetic respondents.
4. Stop there. Don't confirm the price or pay for the panel until I say so. Tell me what each call cost.

When the answers are in, rank the problems by how many people have them and how much they matter. Then show me where that order differs from the reviews: ${report.pains.slice(0, 3).map((p) => p.label.toLowerCase()).join(", ")} came first there.`;
}
