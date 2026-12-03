/**
 * The marketing site's last check before an event leaves for PostHog (posthog-js `before_send`).
 * The site runs PostHog in cookieless mode for one job: which pages visitors land on and where they
 * came from, which is what an Analytics source needs (organic sessions per landing page). So only
 * page views, page leaves and `cta_clicked` (a call-to-action link was clicked, `captureSiteCta`
 * in site-posthog.tsx) go out, page addresses lose their query and hash, and referrers keep only
 * their origin. Campaign tags (utm_*) arrive as their own properties, so the channel survives.
 * `cta_clicked`'s own `cta` and `placement` must be short lowercase slugs, or they're dropped, so
 * no page text can ride along. Imports only the URL helpers, so the unit test needs no browser.
 */
import { cleanUrl, type PostHogEvent } from "./sanitize";

const EVENTS = new Set(["$pageview", "$pageleave", "cta_clicked"]);
/** `cta_clicked`'s own properties: which call to action, and where on the page. */
const CTA_KEYS = new Set(["cta", "placement"]);
const SLUG = /^[a-z][a-z0-9_]{0,31}$/;
const URL_KEYS = new Set(["$current_url", "$session_entry_url", "$initial_current_url"]);
const REFERRER_KEYS = new Set(["$referrer", "$session_entry_referrer", "$initial_referrer"]);

/** A referrer down to its origin; PostHog's "$direct" (no referrer) passes as it is. */
function referrerOrigin(value: unknown): unknown {
  if (typeof value !== "string" || value === "$direct") return value;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

export function sanitizeSiteEvent<T extends PostHogEvent>(event: T | null): T | null {
  if (!event || !EVENTS.has(event.event)) return null;
  const properties: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(event.properties ?? {})) {
    if (CTA_KEYS.has(key)) properties[key] = typeof value === "string" && SLUG.test(value) ? value : null;
    else if (URL_KEYS.has(key)) properties[key] = typeof value === "string" ? cleanUrl(value) : null;
    else if (REFERRER_KEYS.has(key)) properties[key] = referrerOrigin(value);
    else properties[key] = value;
  }
  const out: T = { ...event, properties };
  // Cookieless mode keeps no person, so there's nothing to set on one.
  delete out.$set;
  delete out.$set_once;
  return out;
}
