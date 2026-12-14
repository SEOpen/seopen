import { isAdmin } from "@/lib/admin/access";
import { posthogKey, posthogUiHost } from "@/lib/analytics/config";
import { getCurrentUser } from "@/lib/auth/session";
import { currentWorkspace } from "@/lib/workspace/current";
import { PostHogClient } from "./posthog-client";

/** Mounted by the `(app)` layout inside a Suspense boundary. Renders nothing without a PostHog key. */
export async function PostHogAnalytics() {
  const apiKey = posthogKey();
  if (!apiKey) return null;
  const user = await getCurrentUser();
  if (!user) return null;
  // An account without a workspace gets the page's own error; analytics just stays out of the way.
  const ws = await currentWorkspace().catch(() => null);
  if (!ws) return null;
  // The operator's own use (an admin, or a workspace on the internal plan) is marked so PostHog's
  // test-account filter leaves it out of every chart.
  const internal = ws.plan === "internal" || (await isAdmin(user.id));
  return <PostHogClient apiKey={apiKey} uiHost={posthogUiHost()} userId={user.id} workspaceId={ws.id} plan={ws.plan} internal={internal} />;
}
