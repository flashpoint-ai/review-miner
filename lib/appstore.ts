import type { Review } from "./types.ts";

/**
 * Apple's public review feed: up to 500 recent reviews per country, no key.
 * It's old and moody. The same page can come back empty at one address and full at another,
 * so an empty page is retried at each spelling and reported as a gap if none of them work.
 */
export interface AppStoreResult {
  name: string | null;
  reviews: Review[];
  /** Pages that stayed empty, though a later page had reviews. */
  missing: number[];
}

type Fetcher = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;
const PAGES = 10;
const PAGE_SIZE = 50;

/** Accepts an App Store link or a bare id. */
export function parseAppId(input: string): { id: string; country: string } | null {
  const text = input.trim();
  const id = text.match(/^(?:id)?(\d{6,12})$/)?.[1] ?? text.match(/apps\.apple\.com\/.*\bid(\d{6,12})\b/)?.[1];
  if (!id) return null;
  return { id, country: text.match(/apps\.apple\.com\/([a-z]{2})\//i)?.[1].toLowerCase() ?? "us" };
}

const spellings = (country: string, id: string, page: number) => [
  `https://itunes.apple.com/${country}/rss/customerreviews/page=${page}/id=${id}/sortby=mostrecent/json`,
  `https://itunes.apple.com/${country}/rss/customerreviews/page=${page}/id=${id}/sortby=mostrecent/json?cc=${country}`,
  `https://itunes.apple.com/rss/customerreviews/page=${page}/id=${id}/sortby=mostrecent/json?cc=${country}`,
  `https://itunes.apple.com/${country}/rss/customerreviews/id=${id}/page=${page}/sortby=mostrecent/json`,
];

type Label = { label?: string };
type Entry = { id?: Label; title?: Label; content?: Label; updated?: Label; "im:rating"?: Label };

export function readFeed(data: unknown): (Review & { id: string })[] {
  const entry = (data as { feed?: { entry?: Entry | Entry[] } } | null)?.feed?.entry;
  const list = Array.isArray(entry) ? entry : entry ? [entry] : [];
  return list.flatMap((e) => {
    // Older feeds list the app itself first. It has no rating.
    const rating = Number(e["im:rating"]?.label);
    const title = e.title?.label?.trim() ?? "";
    const body = e.content?.label?.trim() ?? "";
    if (!(rating >= 1 && rating <= 5) || !(title || body)) return [];
    return [{ id: e.id?.label ?? `${title}|${body}`, text: title && body ? `${title}${/[.!?]$/.test(title) ? "" : "."} ${body}` : title || body, rating, date: e.updated?.label?.slice(0, 10) ?? null }];
  });
}

export async function fetchAppStore(id: string, country: string, fetcher: Fetcher = (url) => fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" })): Promise<AppStoreResult> {
  if (!/^\d{6,12}$/.test(id) || !/^[a-z]{2}$/.test(country)) throw new Error("That doesn't look like an App Store link.");
  let reached = false;
  const get = async (url: string) => {
    try {
      const response = await fetcher(url);
      reached = true;
      return response.ok ? await response.json() : null;
    } catch {
      return null;
    }
  };
  const readPage = async (page: number) => {
    for (const url of spellings(country, id, page)) {
      const reviews = readFeed(await get(url));
      if (reviews.length) return reviews;
    }
    return [];
  };

  const lookup = get(`https://itunes.apple.com/lookup?id=${id}&country=${country}`);
  const pages: Awaited<ReturnType<typeof readPage>>[] = [];
  // Two at a time. A short page is the last one.
  for (let page = 1; page <= PAGES; page += 2) {
    const pair = await Promise.all([readPage(page), readPage(page + 1)]);
    pages.push(...pair);
    if (pair.some((p) => p.length > 0 && p.length < PAGE_SIZE - 1) || pair.every((p) => !p.length)) break;
  }
  const last = pages.findLastIndex((p) => p.length > 0);
  if (last < 0 && !reached) throw new Error("Couldn't reach Apple. Check your connection, or whether your network blocks itunes.apple.com.");
  if (last < 0) throw new Error("Apple's review feed came back empty. It does that sometimes, even for big apps. Try again in a while, or paste the reviews.");
  const unique = new Map(pages.flat().map(({ id: key, ...review }) => [key, review]));
  const found = (await lookup) as { results?: { trackName?: string }[] } | null;
  return {
    name: found?.results?.[0]?.trackName ?? null,
    reviews: [...unique.values()],
    missing: pages.slice(0, last).flatMap((p, i) => (p.length ? [] : i + 1)),
  };
}

export function gapNote(missing: number[]): string[] {
  return missing.length ? [`Apple returned nothing for ${missing.length} of the pages, so about ${missing.length * PAGE_SIZE} reviews are missing.`] : [];
}
