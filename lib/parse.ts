import type { Review } from "./types.ts";

const COLUMNS = {
  text: ["review", "reviewtext", "text", "content", "body", "comment", "comments", "feedback", "reviewbody", "description", "message"],
  rating: ["rating", "stars", "star", "score", "starrating", "reviewrating", "overall", "reviewscore"],
  date: ["date", "at", "reviewdate", "created", "createdat", "updated", "timestamp", "time", "submittedat", "publishedat", "published"],
  title: ["title", "summary", "subject", "reviewtitle", "headline"],
};

const LIMIT = 20_000;

/** RFC 4180 style CSV, plus tabs and semicolons. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const firstLine = text.slice(0, text.indexOf("\n") + 1 || undefined);
  const comma = [",", "\t", ";"].map((c) => [c, firstLine.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === comma) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}

const key = (name: string) => name.toLowerCase().replace(/[^a-z]/g, "");

export function toRating(value: string | undefined): number | null {
  const n = Number(value?.trim().match(/^(\d(?:\.\d+)?)\s*(?:\/\s*5|(?:out )?of 5.*|stars?|★+)?$/i)?.[1] ?? NaN);
  return n >= 1 && n <= 5 ? n : null;
}

export function toDate(value: string | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0];
  // Skip 03/04/2026: it could be March or April, and a wrong guess would bend the trend.
  if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(text) && Number(text.split(/[/.-]/)[0]) <= 12 && Number(text.split(/[/.-]/)[1]) <= 12) return null;
  if (/^\d+$/.test(text) && text.length !== 10 && text.length !== 13) return null;
  const date = new Date(/^\d+$/.test(text) ? Number(text) * (text.length === 10 ? 1000 : 1) : text);
  return Number.isNaN(date.getTime()) || date.getUTCFullYear() < 1995 ? null : date.toISOString().slice(0, 10);
}

/** Accepts a CSV with a header row, a JSON list, or plain text with one review per line or paragraph. */
export function parseReviews(input: string): { reviews: Review[]; notes: string[] } {
  const text = input.trim();
  if (!text) throw new Error("Add some reviews first.");
  const notes: string[] = [];
  let reviews: Review[] | null = null;

  if (/^[[{]/.test(text)) {
    let data: unknown;
    try { data = JSON.parse(text); } catch { /* not JSON after all */ }
    const list = Array.isArray(data) ? data : (data as { reviews?: unknown } | undefined)?.reviews;
    if (Array.isArray(list)) {
      reviews = fromRecords(list.map((item) => typeof item === "string" ? { text: item } : Object.fromEntries(Object.entries(item ?? {}).map(([k, v]) => [k, v == null ? "" : String(v)]))));
    }
  }
  if (!reviews) {
    const rows = parseCsv(text);
    const head = rows[0].map(key);
    if (rows.length > 1 && head.some((h) => COLUMNS.text.includes(h))) {
      reviews = fromRecords(rows.slice(1).map((row) => Object.fromEntries(row.map((v, i) => [rows[0][i] ?? `extra${i}`, v]))));
    } else if (rows.length > 1 && head.length > 1 && head.some((h) => COLUMNS.rating.includes(h))) {
      throw new Error("Couldn't find the review text. Name that column \"review\".");
    }
  }
  if (!reviews) {
    const blocks = /\n\s*\n/.test(text) ? text.split(/\n\s*\n/) : text.split("\n");
    reviews = blocks.map((block) => {
      const stars = block.match(/^\s*(?:([1-5])\s*(?:stars?|\/\s*5|★)|(★{1,5})☆*)\s*[:.,-]?\s*/i);
      return { text: block.slice(stars?.[0].length ?? 0).trim(), rating: stars ? Number(stars[1] ?? stars[2].length) : null, date: null };
    });
  }

  const before = reviews.filter((r) => r.text);
  const seen = new Set<string>();
  let clean = before.filter((r) => {
    const id = `${r.rating}|${r.text.toLowerCase()}`;
    // Short reviews like "Great app" repeat honestly. Long ones that repeat are copies.
    if (r.text.length > 40 && seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  if (clean.length < before.length) notes.push(`Removed ${before.length - clean.length} duplicate reviews.`);
  if (clean.length > LIMIT) {
    notes.push(`Read the first ${LIMIT.toLocaleString("en-US")} of ${clean.length.toLocaleString("en-US")} reviews.`);
    clean = clean.slice(0, LIMIT);
  }
  if (!clean.length) throw new Error("No review text found.");
  const undated = clean.filter((r) => !r.date).length;
  if (undated && undated < clean.length) notes.push(`${undated} reviews have no readable date, so trends skip them.`);
  return { reviews: clean, notes };
}

function fromRecords(records: Record<string, string>[]): Review[] {
  const names = [...new Set(records.slice(0, 50).flatMap((r) => Object.keys(r)))];
  const find = (kind: keyof typeof COLUMNS) => COLUMNS[kind].map((want) => names.find((n) => key(n) === want)).find(Boolean);
  const [text, rating, date, title] = [find("text"), find("rating"), find("date"), find("title")];
  if (!text) throw new Error("Couldn't find the review text. Name that column \"review\".");
  return records.map((r) => {
    const head = title && r[title]?.trim();
    const body = r[text]?.trim() ?? "";
    return { text: head && head !== body ? `${head}${/[.!?]$/.test(head) ? "" : "."} ${body}`.trim() : body, rating: toRating(rating && r[rating]), date: toDate(date && r[date]) };
  });
}
