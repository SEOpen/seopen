import Link from "next/link";
import type { ReactNode } from "react";
import { CONNECTIONS_LABEL, connectionsHref, type ConnectionsAnchor } from "../links";

/**
 * A link inside a sentence to the project's Connections tab, where its Google account, properties and
 * Analytics source are set up. Never prefetched: opening /projects/<id> switches the project cookie.
 */
export function ConnectionsLink({ projectId, anchor, children = CONNECTIONS_LABEL }: { projectId: number; anchor?: ConnectionsAnchor; children?: ReactNode }) {
  return (
    <Link href={connectionsHref(projectId, anchor)} prefetch={false} className="text-accent underline-offset-3 hover:underline">
      {children}
    </Link>
  );
}
