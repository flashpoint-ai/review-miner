import type { Review } from "./types.ts";

/**
 * Apple's public review feed: up to 500 recent reviews per country, no key.
 * It's old and patchy: at any one address most pages can come back empty, even for big apps, and
 * which ones differs by spelling. So every page is tried at each spelling, and one that stays
 * empty is reported as a gap. An empty page never means "no more reviews". Only a short one does.
 */
export interface AppStoreResult {
  name: string | null;
  reviews: Review[];
  /** Pages that stayed empty at every address, up to the last page Apple could have. */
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

const SPELLINGS: ((country: string, id: string, page: number) => string)[] = [
  (c, id, p) => `${c}/rss/customerreviews/page=${p}/id=${id}/sortby=mostrecent/json`,
  (c, id, p) => `${c}/rss/customerreviews/page=${p}/id=${id}/sortBy=mostRecent/json`,
  (c, id, p) => `${c}/rss/customerreviews/page=${p}/id=${id}/sortby=mostrecent/json?cc=${c}`,
  (c, id, p) => `rss/customerreviews/page=${p}/id=${id}/sortby=mostrecent/json?cc=${c}`,
  (c, id, p) => `${c}/rss/customerreviews/id=${id}/page=${p}/sortBy=mostRecent/json`,
  (c, id, p) => `${c}/rss/customerreviews/id=${id}/page=${p}/sortby=mostrecent/json`,
  (c, id, p) => `${c}/rss/customerreviews/page=${p}/sortby=mostrecent/id=${id}/json`,
  (c, id, p) => `${c}/rss/customerreviews/page=${p}/id=${id}/sortBy=mostRecent/json?cc=${c}`,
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
  const lookup = get(`https://itunes.apple.com/lookup?id=${id}&country=${country}`);
  const pages = new Map<number, ReturnType<typeof readFeed>>();
  let end = PAGES;
  // One spelling at a time, for whichever pages are still empty.
  for (const spelling of SPELLINGS) {
    const empty = Array.from({ length: end }, (_, i) => i + 1).filter((page) => !pages.has(page));
    if (!empty.length) break;
    await Promise.all(empty.map(async (page) => {
      const reviews = readFeed(await get(`https://itunes.apple.com/${spelling(country, id, page)}`));
      if (!reviews.length) return;
      pages.set(page, reviews);
      if (reviews.length < PAGE_SIZE - 1) end = Math.min(end, page);
    }));
    if (!reached) break;
  }
  if (!pages.size && !reached) throw new Error("Couldn't reach Apple. Check your connection, or whether your network blocks itunes.apple.com.");
  if (!pages.size) throw new Error("Apple's review feed came back empty. It does that sometimes, even for big apps. Try again in a while, or paste the reviews.");
  const unique = new Map([...pages.keys()].sort((a, b) => a - b).flatMap((page) => pages.get(page)!).map(({ id: key, ...review }) => [key, review]));
  const found = (await lookup) as { results?: { trackName?: string }[] } | null;
  return {
    name: found?.results?.[0]?.trackName ?? null,
    reviews: [...unique.values()],
    missing: Array.from({ length: end }, (_, i) => i + 1).filter((page) => !pages.has(page)),
  };
}

export function gapNote(missing: number[]): string[] {
  return missing.length ? [`Apple returned nothing for ${missing.length} of ${PAGES} pages, so up to ${missing.length * PAGE_SIZE} recent reviews may be missing. Running it again later can fill the gaps.`] : [];
}
