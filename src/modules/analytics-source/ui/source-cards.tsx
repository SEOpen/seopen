import type { Project } from "@/lib/projects";
import { currentWorkspace } from "@/lib/workspace/current";
import { plausibleOpen } from "@/modules/plausible/gate";
import { getPlausibleConnection, PlausiblePanel, PlausibleStop } from "@/modules/plausible/ui/panel";
import { getPosthogConnection, PosthogPanel } from "@/modules/posthog/ui/panel";
import { umamiOpen } from "@/modules/umami/gate";
import { getUmamiConnection, UmamiPanel, UmamiStop } from "@/modules/umami/ui/panel";

/**
 * The cards of the Analytics sources that aren't Google's, for a project's Connections tab: PostHog
 * always, Plausible and Umami only where they're open. Where the gate is closed, a project still on
 * Plausible or Umami can only stop using it. GA4 is picked in the Properties card, with Search Console.
 */
export async function AnalyticsSourceCards({ project }: { project: Project }) {
  const [posthog, plausible, umami, workspace] = await Promise.all([getPosthogConnection(), getPlausibleConnection(), getUmamiConnection(), currentWorkspace()]);
  const canUsePlausible = plausibleOpen(workspace);
  const canUseUmami = umamiOpen(workspace);
  return (
    <>
      <PosthogPanel project={project} connection={posthog} />
      {canUsePlausible ? <PlausiblePanel project={project} connection={plausible} /> : !!project.plausibleSite && <PlausibleStop project={project} />}
      {canUseUmami ? <UmamiPanel project={project} connection={umami} /> : !!project.umamiSite && <UmamiStop project={project} />}
    </>
  );
}
