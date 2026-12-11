import { loadActivity } from "@/app/(app)/activity-load";
import { failureLine } from "@/lib/check-failure";
import { getCurrentProject } from "@/lib/projects";
import { currentTimeZone } from "@/lib/workspace/current";

/**
 * GET /api/projects/activity: what is running for the current project and which of its sources need
 * a look, for the sidebar's indicator. Like /api/projects/current, it answers for the project the
 * switcher shows and for no other, and the proxy requires a session. Stored rows only: asking costs nothing.
 */
export async function GET() {
  const project = await getCurrentProject();
  if (!project) return Response.json({ project: null, runs: [], failed: [] }, { headers: { "Cache-Control": "no-store" } });
  const { runs, failed } = await loadActivity(project, await currentTimeZone());
  return Response.json(
    {
      project: { id: project.id, name: project.name },
      runs,
      failed: failed.map((f) => ({ id: f.id, label: f.label, line: failureLine(f.failure), href: f.failure.next.href })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
