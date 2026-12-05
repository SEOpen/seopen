import "server-only";
import { cache } from "react";
import { isAdmin } from "@/lib/admin/access";
import { requireSession } from "@/lib/auth/session";
import { lockedProjectIds } from "@/lib/billing/gates";
import { loadBillingWorkspace } from "@/lib/billing/workspace";
import { getCurrentProject, listArchivedProjects, listProjects } from "@/lib/projects";
import { workspaceScope } from "@/lib/workspace/current";
import { NAV_MODULES } from "@/components/shell/nav-model";
import { rules } from "@/plan-policy/rules";

export interface ShellProject {
  id: number;
  name: string;
  domain: string;
  /** Over the plan's project limit: its data stays, but nothing new runs for it. */
  locked: boolean;
}

/** What the sidebar needs, sent as one promise so the layout's shell stays static. */
export interface ShellData {
  projects: ShellProject[];
  currentId: number | null;
  archived: number;
  owner: boolean;
  email: string;
  /** The sidebar's modules the workspace's plan doesn't include, marked there before anyone clicks one. */
  notIncluded: string[];
}

export const loadShell = cache(async (): Promise<ShellData> => {
  const user = await requireSession();
  const [projects, current, archived, owner, scope] = await Promise.all([listProjects(), getCurrentProject(), listArchivedProjects(), isAdmin(user.id), workspaceScope()]);
  const billing = await loadBillingWorkspace(scope.workspaceId);
  const locked = lockedProjectIds(billing, projects);
  return {
    projects: projects.map((p) => ({ id: p.id, name: p.name, domain: p.domain, locked: locked.has(p.id) })),
    currentId: current?.id ?? null,
    archived: archived.length,
    owner,
    email: user.email,
    notIncluded: NAV_MODULES.filter((m) => !rules.planIncludes(billing, m)),
  };
});
