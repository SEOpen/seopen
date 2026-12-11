/**
 * Where a project's connections are set up: the Connections tab of its settings, which holds the Google
 * card, the property mapping, the sync card and each Analytics source's card. `anchor` is a card's id on
 * that page. It imports nothing, so every source's panel can link there without a cycle.
 */
export type ConnectionsAnchor = "sync" | "google" | "properties" | "posthog" | "plausible" | "umami";

export const connectionsHref = (projectId: number, anchor?: ConnectionsAnchor) => `/projects/${projectId}/settings/connections${anchor ? `#${anchor}` : ""}`;

/** What the page is called wherever a sentence sends someone to it. */
export const CONNECTIONS_LABEL = "Settings > Connections";
