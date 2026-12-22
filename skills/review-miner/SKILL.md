---
name: review-miner
description: Rank the pain points in a set of customer reviews, with real quotes. Works on an App Store link, a CSV, JSON or pasted text. Use when someone asks what customers complain about, why an app is rated badly, or what to fix first.
---

# Review Miner

Run from this repo's root. No keys and no install needed (Node 22.18 or newer).

1. Get the reviews: an App Store link, or a file with a `review` column (`rating` and `date` help). Save pasted reviews to a text file, one per line.
2. Run `node scripts/mine.ts <file or link>`. It prints JSON. Add `--md` for a report.
3. Lead with the top 3 `pains`: the count, the share of unhappy reviews, and one quote each. Mention anything with a `trend` of 10 or more, and any useful `phrases`.
4. Pass on everything in `notes`. If `unsorted` is large, read some of those reviews yourself before you call the ranking complete.

Rules:
- Quote only what's in `quotes`. Never reword a quote or make one up.
- Counts are reviews, not customers. Say so.
- If Apple's feed comes back empty, say that. Don't report it as "no complaints."

If they want to know how many customers feel each pain, `--ask --audience "who they are"` prints a prompt for the Flashpoint MCP. It's paid, so get a yes first, and never confirm a panel price for them.
