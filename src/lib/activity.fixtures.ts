import type { RunReading } from "./activity";

/** Runs in every state, for the card preview (/dev/cards) and tests: the worker isn't started locally, so this is how the states are seen. */
const NOW = new Date("2026-11-10T12:10:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const MIN = 60_000;

export const FIXTURE_NOW = NOW;

export const RUN_FIXTURES: { name: string; runs: RunReading[] }[] = [
  {
    name: "first run: a crawl, a rank check and an AI run just started",
    runs: [
      { id: "audit", label: "Site audit crawl", href: "/audit", state: "queued", startedAt: ago(0), past: [], timing: "A 500-page crawl usually takes 10 to 20 minutes." },
      { id: "rank", label: "Rank check", href: "/rank", state: "queued", startedAt: ago(0), past: [], timing: "This usually takes a few minutes, and results appear as they arrive." },
      { id: "ai", label: "AI visibility run", href: "/ai", state: "queued", startedAt: ago(0), past: [], timing: "Answers arrive over a few minutes, a few at a time." },
    ],
  },
  {
    name: "running, with counts and this project's own timings",
    runs: [
      { id: "audit", label: "Site audit crawl", href: "/audit", state: "running", startedAt: ago(6), progress: { done: 212, total: 500, unit: "pages", upTo: true }, past: [14 * MIN, 12 * MIN, 17 * MIN], timing: "A 500-page crawl usually takes 10 to 20 minutes." },
      { id: "rank", label: "Scheduled rank check", href: "/rank", state: "running", startedAt: ago(3), progress: { done: 31, total: 48, unit: "keywords" }, past: [4 * MIN, 5 * MIN], timing: "This usually takes a few minutes, and results appear as they arrive." },
      { id: "local:7", label: "Local SEO check: Fernhill Roasters", href: "/local/7", state: "running", startedAt: ago(1), progress: { done: 40, total: 150, unit: "points" }, past: [], timing: "Google Maps results usually land within a few minutes." },
    ],
  },
  {
    name: "a crawl reading its results, and a sync loading history",
    runs: [
      { id: "audit", label: "Site audit crawl", href: "/audit", state: "running", startedAt: ago(15), phase: "Crawl finished, reading the results", past: [14 * MIN], timing: "A 500-page crawl usually takes 10 to 20 minutes." },
      { id: "sync:gsc", label: "Search Console sync", href: "/gsc", state: "running", startedAt: ago(2), phase: "Loading history, oldest first", past: [], timing: "The first sync pulls the last few days, then backfills history in the background." },
    ],
  },
  {
    name: "a run that stopped reporting",
    runs: [{ id: "ai", label: "AI visibility run", href: "/ai", state: "stuck", startedAt: ago(8 * 24 * 60), progress: { done: 5, total: 15, unit: "answers" }, past: [], timing: "Answers arrive over a few minutes, a few at a time." }],
  },
];
