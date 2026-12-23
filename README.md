# Review Miner

**Turn hundreds of reviews into the few problems worth fixing.**

**[Try the live demo](https://review-miner-pi.vercel.app)** (made-up data to start, free, no keys)

## The problem

You have hundreds of reviews and no time to read them. So the roadmap follows whoever complained last, or the one-star review someone pasted in Slack. Ask an AI to sum them up and you get tidy themes with no way to see where they came from.

## A better way

You open one ranked list: what people complain about most, what's getting worse, and the exact words behind each one. When someone asks "how do we know?", you show them the quotes.

## How Review Miner gets you there

1. **Give it reviews.** Paste an App Store link, open a CSV, or paste anything you can copy.
2. **It sorts the unhappy ones into themes.** Plain rules, no model, so you can see why a review landed where it did.
3. **You get a ranked list** with counts, trends and quotes.

It's free, with no model and no API key.

## Example output

**This is the sample file: 86 made-up reviews of a fictional budgeting app,** 66 of them unhappy. The top of the list:

| Pain | Unhappy reviews | Share | Trend |
| --- | --- | --- | --- |
| Logging in and accounts | 14 | 21% | up 42 points |
| Price and subscriptions | 13 | 20% | down 3 points |
| Syncing and lost data | 11 | 17% | down 21 points |

> "Since the October update I have to sign in every single time I open it." (2 stars)

![Complaints from a made-up budgeting app, ranked, with quotes for the top one](docs/screenshot.png)

To get this yourself, run `node scripts/mine.ts data/sample.csv --md`. For how it does on real reviews, see [How good is it?](#how-good-is-it)

## Next steps

### What works now, and what needs a key

| | What you get | What you need |
| --- | --- | --- |
| **Now** | The whole app: complaints ranked, what's rising, and the quotes behind each one | Nothing. No key at all |
| **Ask people** | Whether people who didn't leave a review have the same problem | Optional. The app writes a survey prompt to paste into an agent with the [Flashpoint MCP](https://docs.flashpoint.ai) |

### Try it

You need Node.js 22.18 or newer. The command line has no dependencies, so there is nothing to install:

```bash
git clone https://github.com/flashpoint-ai/review-miner
cd review-miner
node scripts/mine.ts data/sample.csv --md
```

Then use your own:

```bash
node scripts/mine.ts reviews.csv --md > pains.md
node scripts/mine.ts https://apps.apple.com/us/app/your-app/id123456789
```

Without `--md` it prints JSON, so an agent can use it.

To use the app instead:

```bash
npm install
npm run dev
```

### Use it from Claude Code

```bash
mkdir -p .claude/skills && cp -r skills/review-miner .claude/skills/
```

Then ask: "What do people hate about this app?" and paste a link.

### Ask real people

Reviews only come from people who write reviews. To find out [how many customers feel the same](#how-many-customers-feel-this), ask them.

<!-- tagline:start (edit docs/tagline.md in flashpoint-ai/mcp-examples) -->
**[Flashpoint MCP](https://docs.flashpoint.ai):** Survey real people from any AI agent, and pay per call in USDC.

```bash
claude mcp add --transport http flashpoint https://api.flashpoint.ai/mcp
```
<!-- tagline:end -->

### Deploy your own

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fflashpoint-ai%2Freview-miner&project-name=review-miner&repository-name=review-miner)

There are no settings and no secrets.

---

## What to feed it

| Source | How |
| --- | --- |
| App Store | Paste the link. It reads up to 500 recent reviews for that country. Apple's feed often skips pages, so you may get fewer, and it tells you when that happens |
| A CSV or JSON export | Needs a `review` column (`text`, `content` and `body` work too). `rating` and `date` make the results better |
| Anything you can copy | One review per line. Start a line with `2 stars:` to add a rating |

Files and pasted reviews are read in your browser and go nowhere else. App Store links go through your own server, because Apple's feed doesn't answer browsers directly.

Only collect reviews you're allowed to use. Check a site's terms before you copy from it.

## How it works

1. **Keep the unhappy reviews:** 3 stars or fewer. If there are no stars, it looks for complaint wording.
2. **Sort each sentence into themes** like crashes, price, sync or support. A review can fit more than one, and counts once for each. "No ads" and "never crashes" are ignored.
3. **Find what the themes miss.** Phrases that show up at least twice as often in unhappy reviews as in happy ones get their own section.
4. **Rank by how many reviews mention it.** With enough dated reviews (30 on each side), it compares the newer half to the older half and marks what's rising.

### How good is it?

We ran it on 3,000 unhappy reviews, each over 25 characters, from a [public set of Android app reviews](https://huggingface.co/datasets/sealuzh/app_reviews) and read 90 of the matches. About 9 in 10 were in the right theme. A little under half of the reviews matched any theme. Many of the rest were too vague to sort, and some were in other languages. The rules for updates, logins and removed features were widened after that check.

So trust the order at the top more than the exact counts, and read the quotes. The themes are written for English.

### Apple's feed is unreliable

It's public and free, but the same page can come back empty one minute and full the next. Review Miner tries four addresses for each page and tells you if there's a gap. If the whole feed is empty, you get an error, never "no complaints."

## How many customers feel this?

Reviews come from people who write reviews. Ten angry posts about login could be ten people or half your customers, and most customers who leave never post at all.

The app writes a prompt that turns your top pains into a short survey. Paste it into an agent with the Flashpoint MCP. It drafts the questions and gets you a price to ask real customers, then waits for your OK. Drafting and pricing cost about 1 USDC in calls ([prices](https://flashpoint.ai/llms.txt)). The panel is extra, at the price you're quoted. Only the theme names go into the prompt, never the reviews. Everything above works without it.

## Change it

| To change | Edit |
| --- | --- |
| The themes | `lib/themes.ts`. Add an id, a label, survey wording and the words to look for |
| What counts as unhappy | `isUnhappy` in `lib/mine.ts` |
| The survey prompt | `askPrompt` in `lib/mine.ts` |

`npm test` covers every theme, the file formats, and the App Store gaps.

## License

MIT
