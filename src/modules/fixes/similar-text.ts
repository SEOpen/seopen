import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditCrawls, auditPages, fixes } from "@/db/schema";
import { safeFetch } from "@/lib/web/fetch";
import { decodeEntities, elements, pageFacts, stripComments, stripTags, withoutElements, wordCount } from "@/lib/web/html";
import { inScope, type ProjectScope } from "@/lib/workspace";
import { pathOf } from "./catalog";
import { similarMatch } from "./pairs";

/**
 * What two pages the crawl called similar actually share, read from the live pages. The crawl
 * scores whole pages, and a site repeats its menus, footer and calls to action on every one, so
 * two pages with their own words can still score alike. This sets the text a third page of the
 * site also has (the reference page) apart from each page's own, and measures how much of the
 * pages' own wording is the same. It's a measurement, not a verdict on the finding.
 */
export interface SimilarText {
  /** Of the shorter page's own wording, the share (0 to 100) also on the other page: 5-word runs in common. */
  own_shared_pct: number;
  /** Of each page's text, the share (0 to 100) that the reference page has too. */
  site_wide_pct: number;
  site_wide_match_pct: number;
  /** The longest run of own wording both pages share, when there's one worth quoting. */
  sample: string | null;
  /** The page compared against for text the site repeats. */
  reference: string;
  measured_at: string;
}

/** Elements whose text is one block: compared whole against the reference page. */
const BLOCKS = ["p", "li", "h1", "h2", "h3", "h4", "h5", "h6", "td", "th", "dd", "dt", "blockquote", "figcaption", "summary", "caption", "label", "button"];
const HIDDEN = ["script", "style", "noscript", "template", "svg"];
/** Below this many words of its own, a page is too thin to say anything useful about. */
export const MIN_OWN_WORDS = 40;
const SHINGLE = 5;

/** A block's text as the page shows it: one space between words, none before punctuation. */
const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/ ([,.;:!?%)\]])/g, "$1").replace(/([(\[]) /g, "$1").trim();
/** A block's text for comparing: case and trailing punctuation don't count. */
const key = (s: string) => s.toLowerCase().replace(/[\s.,:;!?·|–—-]+$/, "");
const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;
const words = (s: string) => s.toLowerCase().match(WORD) ?? [];

/** A page's text in blocks, in page order and as written, without scripts, styles and markup. */
export function textBlocks(html: string): string[] {
  const body = withoutElements(stripComments(html), HIDDEN);
  return elements(body, BLOCKS)
    .map((el) => tidy(decodeEntities(stripTags(el.inner))))
    .filter((t) => wordCount(t) > 0);
}

function shingles(blocks: string[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const block of blocks) {
    const w = words(block);
    for (let i = 0; i + SHINGLE <= w.length; i++) out.set(w.slice(i, i + SHINGLE).join(" "), w.slice(i, i + SHINGLE));
  }
  return out;
}

/**
 * The longest stretch of a page's own words whose every 5-word run the other page has too, quoted
 * as the page writes it: its case and punctuation, from the start of its first word to the end of
 * its last ("$3,500", not "3 500").
 */
function longestShared(blocks: string[], other: Map<string, string[]>): string | null {
  let best: { text: string; length: number } = { text: "", length: 0 };
  for (const block of blocks) {
    const found = [...block.matchAll(WORD)];
    const w = found.map((m) => m[0].toLowerCase());
    let start = -1;
    for (let i = 0; i + SHINGLE <= w.length + 1; i++) {
      const hit = i + SHINGLE <= w.length && other.has(w.slice(i, i + SHINGLE).join(" "));
      if (hit && start < 0) start = i;
      if (!hit && start >= 0) {
        const end = i - 1 + SHINGLE;
        if (end - start > best.length) best = { text: quoteSpan(block, found[start], found[end - 1]), length: end - start };
        start = -1;
      }
    }
  }
  if (best.length < 8) return null;
  return best.text.length > 140 ? `${best.text.slice(0, 137).replace(/\s+\S*$/, "").replace(/[,;:.]$/, "")}…` : best.text;
}

/** The block's text from one word to another, widened to whole tokens ("$3,500" keeps its "$"). */
function quoteSpan(block: string, first: RegExpMatchArray, last: RegExpMatchArray): string {
  let from = first.index!;
  let to = last.index! + last[0].length;
  while (from > 0 && !/\s/.test(block[from - 1])) from--;
  while (to < block.length && !/\s/.test(block[to])) to++;
  return block.slice(from, to).replace(/[,;:]$/, "");
}

const pct = (part: number, whole: number) => (whole ? Math.round((100 * part) / whole) : 0);

/**
 * Measures two pages against each other and a reference page of the same site, from their HTML.
 * Null when either page has too few words of its own to say anything about.
 */
export function measureSimilarText(page: string, match: string, reference: { html: string; path: string }, now = new Date()): SimilarText | null {
  const site = new Set(textBlocks(reference.html).map(key));
  const read = (html: string) => {
    const blocks = textBlocks(html);
    const own = blocks.filter((b) => !site.has(key(b)));
    const total = blocks.reduce((n, b) => n + wordCount(b), 0);
    const ownWords = own.reduce((n, b) => n + wordCount(b), 0);
    return { own, total, ownWords };
  };
  const a = read(page);
  const b = read(match);
  if (a.ownWords < MIN_OWN_WORDS || b.ownWords < MIN_OWN_WORDS) return null;
  const sa = shingles(a.own);
  const sb = shingles(b.own);
  if (!sa.size || !sb.size) return null;
  let common = 0;
  for (const k of sa.keys()) if (sb.has(k)) common++;
  const ownShared = pct(common, Math.min(sa.size, sb.size));
  return {
    own_shared_pct: ownShared,
    site_wide_pct: pct(a.total - a.ownWords, a.total),
    site_wide_match_pct: pct(b.total - b.ownWords, b.total),
    sample: ownShared >= 10 ? longestShared(a.own, sb) : null,
    reference: reference.path,
    measured_at: now.toISOString(),
  };
}

/** Pairs read in one run, so a big audit doesn't fetch hundreds of pages at once; the next sync reads the rest. */
export const PAIRS_PER_RUN = 10;
const FETCH_TIMEOUT_MS = 15_000;

/** A page's HTML when it's worth reading: answered 2xx, whole, and not empty until JavaScript runs. */
async function fetchPage(url: string): Promise<string | null> {
  try {
    const r = await safeFetch(url, { timeoutMs: FETCH_TIMEOUT_MS });
    if (r.status < 200 || r.status >= 300 || r.truncated) return null;
    return pageFacts(r.body).jsShell ? null : r.body;
  } catch {
    return null;
  }
}

/**
 * The page to compare against: one the newest finished crawl found answering 200, other than the
 * pages being measured. The home page when it can be, since it carries the whole template.
 */
async function referencePages(scope: ProjectScope, exclude: Set<string>, limit = 3): Promise<string[]> {
  const [crawl] = await db
    .select({ id: auditCrawls.id })
    .from(auditCrawls)
    .where(and(eq(auditCrawls.workspaceId, scope.workspaceId), eq(auditCrawls.projectId, scope.projectId), eq(auditCrawls.status, "done")))
    .orderBy(desc(auditCrawls.finishedAt))
    .limit(1);
  if (!crawl) return [];
  const rows = await db
    .select({ url: auditPages.url })
    .from(auditPages)
    .where(and(eq(auditPages.workspaceId, scope.workspaceId), eq(auditPages.crawlId, crawl.id), eq(auditPages.statusCode, 200)))
    .orderBy(asc(auditPages.depth), sql`length(${auditPages.url})`)
    .limit(limit + exclude.size);
  return rows.map((r) => r.url).filter((u) => !exclude.has(u)).slice(0, limit);
}

/**
 * Measures the open similar-content fixes that don't have a measurement yet, up to PAIRS_PER_RUN,
 * and stores each as `evidence.similar_text`. A sync clears evidence, so each sync's run measures
 * again. Pages that can't be read are left without one, never stored as 0%.
 */
export async function measureSimilarFixes(scope: ProjectScope, now = new Date()): Promise<{ measured: number; skipped: number }> {
  const open = await db
    .select({ id: fixes.id, url: fixes.url, detail: fixes.detail, evidence: fixes.evidence })
    .from(fixes)
    .where(and(inScope(fixes, scope), eq(fixes.source, "audit"), eq(fixes.code, "duplicate-content"), eq(fixes.status, "open"), sql`(${fixes.evidence} ->> 'similar_text') is null`))
    .orderBy(desc(fixes.pageImpressions), asc(fixes.id))
    .limit(PAIRS_PER_RUN);
  const pairs = open.flatMap((f) => {
    const match = similarMatch(f.detail)?.url;
    return match && match !== f.url ? [{ fix: f, match }] : [];
  });
  if (!pairs.length) return { measured: 0, skipped: open.length };

  const html = new Map<string, Promise<string | null>>();
  const get = (url: string) => {
    if (!html.has(url)) html.set(url, fetchPage(url));
    return html.get(url)!;
  };
  const inPairs = new Set(pairs.flatMap((p) => [p.fix.url, p.match]));
  let reference: { html: string; path: string } | null = null;
  for (const url of await referencePages(scope, inPairs)) {
    const body = await get(url);
    if (body) {
      reference = { html: body, path: pathOf(url) };
      break;
    }
  }
  if (!reference) return { measured: 0, skipped: open.length };

  let measured = 0;
  for (const { fix, match } of pairs) {
    const [page, other] = await Promise.all([get(fix.url), get(match)]);
    const result = page && other ? measureSimilarText(page, other, reference, now) : null;
    if (!result) continue;
    await db
      .update(fixes)
      .set({ evidence: sql`coalesce(${fixes.evidence}, '{}'::jsonb) || ${JSON.stringify({ similar_text: result })}::jsonb` })
      .where(and(inScope(fixes, scope), eq(fixes.id, fix.id), eq(fixes.status, "open")));
    measured++;
  }
  return { measured, skipped: open.length - measured };
}
