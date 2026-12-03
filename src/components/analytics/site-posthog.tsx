"use client";

import posthog, { type PostHog } from "posthog-js";
import { useEffect } from "react";
import { INGEST_PATH } from "@/lib/analytics/config";
import { sanitizeSiteEvent } from "@/lib/analytics/site-event";

/**
 * PostHog on the marketing site, in cookieless mode: nothing is stored in the browser (no cookie,
 * no local or session storage), and PostHog's servers tell visits apart with a hash that changes
 * daily. So there's no consent banner. It sends page views, page leaves and `cta_clicked`, through /ingest on
 * this host (next.config.ts), and `before_send` (src/lib/analytics/site-event.ts) strips queries
 * and trims referrers. Do Not Track turns it off. A named instance, so on one host (local dev,
 * previews) it never shares state with the app's PostHog.
 *
 * Cookieless events are dropped unless the PostHog project has cookieless mode switched on.
 */
let site: PostHog | undefined;

/**
 * Records a click on one of the site's calls to action, such as a sign-up button, as `cta_clicked`.
 * `cta` names it and `placement` says where on the page it was; both are short lowercase slugs
 * (site-event.ts drops anything else). Sent at once, by beacon, since the click usually leaves the
 * page. Does nothing until SitePostHog has started, so a copy without a site key sends nothing.
 */
export function captureSiteCta(cta: string, placement: string) {
  site?.capture("cta_clicked", { cta, placement }, { send_instantly: true, transport: "sendBeacon" });
}

export function SitePostHog({ apiKey, uiHost }: { apiKey: string; uiHost: string }) {
  useEffect(() => {
    site = posthog.init(
      apiKey,
      {
        api_host: INGEST_PATH,
        ui_host: uiHost,
        defaults: "2026-08-30",
        cookieless_mode: "always",
        person_profiles: "identified_only",
        respect_dnt: true,
        autocapture: false,
        capture_pageleave: true,
        disable_capture_url_hashes: true,
        rageclick: false,
        capture_dead_clicks: false,
        capture_heatmaps: false,
        capture_performance: false,
        capture_exceptions: false,
        logs: { captureConsoleLogs: false },
        disable_session_recording: true,
        disable_surveys: true,
        disable_product_tours: true,
        disable_conversations: true,
        disable_web_experiments: true,
        advanced_disable_flags: true,
        disable_external_dependency_loading: true,
        before_send: sanitizeSiteEvent,
      },
      "site",
    );
  }, [apiKey, uiHost]);

  return null;
}
