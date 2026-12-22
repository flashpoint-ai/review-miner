"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import { sampleCsv, sampleName } from "../data/sample.ts";
import { parseAppId } from "../lib/appstore.ts";
import { askPrompt, mine, toMarkdown } from "../lib/mine.ts";
import { parseReviews } from "../lib/parse.ts";
import type { Pain, Report, Review } from "../lib/types.ts";
import { AskPeople, download, Foot, TopBar } from "./shell.tsx";

const load = (text: string) => {
  const { reviews, notes } = parseReviews(text);
  return mine(reviews, { notes });
};
const percent = (n: number) => `${Math.round(n * 100)}%`;
const month = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

export default function Page() {
  const [source, setSource] = useState({ name: sampleName, sample: true });
  const [report, setReport] = useState<Report>(() => load(sampleCsv));
  const [open, setOpen] = useState(report.pains[0]?.id ?? "");
  const [link, setLink] = useState("");
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const show = (next: Report, name: string, sample = false) => {
    setReport(next);
    setOpen(next.pains[0]?.id ?? "");
    setSource({ name, sample });
    setError("");
    requestAnimationFrame(() => document.getElementById("pains")?.scrollIntoView());
  };
  const attempt = (work: () => void) => {
    try {
      work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that.");
    }
  };

  async function fetchApp() {
    if (!parseAppId(link)) return setError("Paste an App Store link, like https://apps.apple.com/us/app/name/id123456789.");
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/appstore?app=${encodeURIComponent(link)}`);
      const data = (await response.json()) as { error?: string; name: string | null; reviews: Review[]; notes: string[] };
      if (!response.ok) throw new Error(data.error);
      show(mine(data.reviews, { notes: data.notes }), data.name ?? "This app");
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn't reach the App Store.");
    } finally {
      setBusy(false);
    }
  }
  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const text = await file.text();
    attempt(() => show(load(text), file.name.replace(/\.\w+$/, "")));
  }

  const top = report.pains[0];
  const active = report.pains.find((p) => p.id === open) ?? top;
  const prompt = useMemo(() => askPrompt(report), [report]);

  return (
    <main className="board" id="top">
      <TopBar name="Review Miner" links={[["#top", "Add reviews"], ["#pains", "Pains"], ["#phrases", "More"], ["#ask", "Ask people"]]} />

      <section className="panel hero">
        <h1>What do your reviews keep complaining about?</h1>
        <p>Paste an App Store link, or bring reviews from anywhere.</p>
        <form className="search" onSubmit={(e) => { e.preventDefault(); void fetchApp(); }}>
          <input type="text" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://apps.apple.com/us/app/…" aria-label="App Store link" />
          <button className="go" disabled={busy}>{busy ? "Reading reviews…" : "Find the pains"}</button>
        </form>
        <div className="row others">
          <label className="ghost file">Open a CSV<input type="file" accept=".csv,.tsv,.txt,.json" onChange={readFile} /></label>
          <details>
            <summary className="ghost">Paste reviews</summary>
            <div className="paste">
              <textarea rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"1 star: Crashes every time I open it\n4 stars: Love the new design"} aria-label="Reviews, one per line" />
              <button type="button" className="go" onClick={() => attempt(() => show(load(paste), "Your reviews"))}>Find the pains</button>
            </div>
          </details>
          {!source.sample && <button type="button" className="ghost" onClick={() => show(load(sampleCsv), sampleName, true)}>Back to the sample</button>}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      <section className="panel" id="pains">
        <div className="head">
          <h2>{source.name}</h2>
          <button type="button" className="ghost" onClick={() => download("pains.md", toMarkdown(report, source.name), "text/markdown")}>Download report</button>
        </div>
        {source.sample && <p className="small sample">A made-up budgeting app with made-up reviews.</p>}
        <div className="stats">
          <div className="card"><b className="num">{report.total.toLocaleString("en-US")}</b><span>reviews{report.from && report.to && `, ${month(report.from)} to ${month(report.to)}`}</span></div>
          <div className="card"><b className="num">{report.unhappy.toLocaleString("en-US")}</b><span>unhappy{report.stars !== null && " (3 stars or fewer)"}</span></div>
          <div className="card lead"><b className="num">{top ? top.label : "Nothing stands out"}</b><span>{top ? `comes up most, in ${percent(top.share)} of unhappy reviews` : "No complaint matched a theme"}</span></div>
        </div>
        {active && (
          <div className="mine">
            <ol className="bars">
              {report.pains.slice(0, 10).map((pain) => (
                <li key={pain.id}>
                  <button type="button" aria-pressed={pain.id === active.id} onClick={() => { setOpen(pain.id); if (matchMedia("(max-width: 800px)").matches) requestAnimationFrame(() => document.getElementById("quotes")?.scrollIntoView()); }}>
                    <span className="bar-top"><span>{pain.label}{pain.trend !== null && pain.trend >= 10 && <em>Rising</em>}</span><b>{pain.count}</b></span>
                    <span className="bar"><i style={{ width: `${(pain.count / top.count) * 100}%` }} /></span>
                  </button>
                </li>
              ))}
            </ol>
            <Quotes pain={active} key={active.id} />
          </div>
        )}
        {report.unsorted > 0 && <p className="small under">{report.unsorted} unhappy {report.unsorted === 1 ? "review" : "reviews"} fit no theme.</p>}
        {report.notes.map((note) => <p className="small under" key={note}>{note}</p>)}
      </section>

      <section className="panel" id="phrases">
        <h2>Also coming up</h2>
        {report.phrases.length ? (
          <ul className="phrases">
            {report.phrases.map((p) => <li className="card" key={p.text}><h3>{p.text}</h3><span className="small">{p.count} unhappy reviews</span><blockquote><p>{p.quote}</p></blockquote></li>)}
          </ul>
        ) : <p>No other phrase stands out in the unhappy reviews.</p>}
      </section>

      {report.pains.length > 0 && <AskPeople title="How many customers feel this?" lede="Reviews come from people who write reviews. Ask real customers which of these they've hit, and which would make them leave." prompt={prompt} />}
      <Foot repo="review-miner">Pasted reviews and files stay in your browser. App Store reviews come from Apple&apos;s public feed.</Foot>
    </main>
  );
}

function Quotes({ pain }: { pain: Pain }) {
  return (
    <div className="card quotes" id="quotes" aria-live="polite">
      <h3>{pain.label}</h3>
      <p className="small">{percent(pain.share)} of unhappy reviews{pain.trend !== null && Math.abs(pain.trend) >= 5 && <strong className={pain.trend > 0 ? "up" : "down"}>{pain.trend > 0 ? "Up" : "Down"} {Math.abs(pain.trend)} points lately</strong>}</p>
      {pain.quotes.map((q) => (
        <blockquote key={q.text}><p>{q.text}</p><footer>{[q.rating && `${q.rating} ${q.rating === 1 ? "star" : "stars"}`, q.date && month(q.date)].filter(Boolean).join(", ")}</footer></blockquote>
      ))}
    </div>
  );
}
