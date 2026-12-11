import { Suspense } from "react";
import { PropertyMapping } from "./mapping";
import { ConnectionPanel, getConnection, isUsable } from "./status";

/**
 * Google's two cards on a project's Connections tab: the account, then, once it can be read, which
 * Search Console and GA4 property each project uses (with the import of sites that aren't projects yet).
 */
export async function GoogleConnectionCards({ currentProjectId }: { currentProjectId: number }) {
  const connection = await getConnection();
  return (
    <>
      <ConnectionPanel connection={connection} />
      {isUsable(connection) && (
        // The property lists come from Google, so the cards around them don't wait.
        <Suspense fallback={<div className="panel h-40" />}>
          <PropertyMapping currentProjectId={currentProjectId} />
        </Suspense>
      )}
    </>
  );
}
