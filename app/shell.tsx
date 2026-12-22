"use client";

import { useState, type ReactNode } from "react";

export const INSTALL = "claude mcp add --transport http flashpoint https://api.flashpoint.ai/mcp";

export function TopBar({ name, links }: { name: string; links: [string, string][] }) {
  return (
    <header className="topbar">
      <a className="brand" href="#top">
        <span className="logo" aria-hidden="true"><i /><i /></span>
        {name}
      </a>
      <nav aria-label="Jump to">
        {links.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
      </nav>
    </header>
  );
}

export function CopyButton({ text, label, className = "ghost" }: { text: string; label: string; className?: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2000);
  }
  return (
    <button type="button" className={className} onClick={copy} aria-live="polite">
      {state === "done" ? "Copied" : state === "failed" ? "Select the text to copy" : label}
    </button>
  );
}

export function download(name: string, text: string, type = "text/csv") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The optional step: a prompt for an agent that has the Flashpoint MCP. The app itself never calls or pays for anything. */
export function AskPeople({ title, lede, prompt }: { title: string; lede: string; prompt: string }) {
  return (
    <section className="panel ask" id="ask">
      <div className="ask-copy">
        <h2>{title}</h2>
        <p>{lede}</p>
        <CopyButton text={prompt} label="Copy the prompt" className="go people" />
        <p className="small">
          Optional and paid. This page never contacts Flashpoint. Your agent drafts the survey and gets a price
          (about 1 USDC in calls), then waits for your OK before anyone is recruited.
        </p>
        <details>
          <summary>Add Flashpoint to Claude Code</summary>
          <pre>{INSTALL}</pre>
        </details>
      </div>
      <pre className="prompt" tabIndex={0} aria-label="Prompt for your agent">{prompt}</pre>
    </section>
  );
}

export function Foot({ repo, children }: { repo: string; children: ReactNode }) {
  return (
    <footer className="foot">
      <p>{children}</p>
      <p><a href={`https://github.com/flashpoint-ai/${repo}`}>Code on GitHub</a> (MIT). Built by <a href="https://flashpoint.ai">Flashpoint</a>.</p>
    </footer>
  );
}
