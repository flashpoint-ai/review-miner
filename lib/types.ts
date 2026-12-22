export interface Review {
  text: string;
  /** 1 to 5, or null when the source has no stars. */
  rating: number | null;
  /** YYYY-MM-DD, or null. */
  date: string | null;
}

export interface Pain {
  id: string;
  label: string;
  /** Reviews that mention it. Each review counts once. */
  count: number;
  /** Share of the unhappy reviews that mention it, 0 to 1. */
  share: number;
  /** Average stars of the reviews that mention it. */
  stars: number | null;
  /** Share in the newest half minus share in the older half, in points. Null without enough dates. */
  trend: number | null;
  quotes: { text: string; rating: number | null; date: string | null }[];
}

export interface Report {
  total: number;
  /** Reviews counted as unhappy: 3 stars or fewer, or complaint wording when there are no stars. */
  unhappy: number;
  stars: number | null;
  from: string | null;
  to: string | null;
  pains: Pain[];
  /** Phrases that stand out in unhappy reviews but fit none of the themes. */
  phrases: { text: string; count: number; quote: string }[];
  /** Unhappy reviews that matched no theme. */
  unsorted: number;
  notes: string[];
}
