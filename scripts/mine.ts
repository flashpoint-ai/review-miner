// Rank the pain points in a file of reviews, or in an app's recent App Store reviews.
//   node scripts/mine.ts reviews.csv
//   node scripts/mine.ts https://apps.apple.com/us/app/name/id123456789 --md > pains.md
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { fetchAppStore, gapNote, parseAppId } from "../lib/appstore.ts";
import { askPrompt, mine, toMarkdown } from "../lib/mine.ts";
import { parseReviews } from "../lib/parse.ts";

const HELP = `Usage: node scripts/mine.ts <reviews.csv | reviews.txt | reviews.json | App Store link> [options]

  --md               print a Markdown report instead of JSON
  --ask              print a prompt to check the pains with real customers (Flashpoint, paid, optional)
  --audience <text>  who your customers are, for --ask

A CSV needs a header row with a "review" column. "rating" and "date" make the results better.`;

try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { md: { type: "boolean" }, ask: { type: "boolean" }, audience: { type: "string" }, help: { type: "boolean", short: "h" } } });
  const [input] = positionals;
  if (values.help || !input) {
    console.log(HELP);
    if (!values.help) process.exitCode = 1;
  } else {
    const app = parseAppId(input);
    const { reviews, notes, name } = app ? await fromApple(app) : { ...parseReviews(readFileSync(input, "utf8")), name: null };
    const report = mine(reviews, { notes });
    if (values.ask) console.log(askPrompt(report, undefined, values.audience));
    else if (values.md) process.stdout.write(toMarkdown(report, name ?? undefined));
    else console.log(JSON.stringify(report, null, 2));
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

async function fromApple({ id, country }: { id: string; country: string }) {
  const { name, reviews, missing } = await fetchAppStore(id, country);
  return { name, reviews, notes: gapNote(missing) };
}
