import { ModuleTabs } from "@/components/ui/tabs";
import { connectionsHref } from "@/modules/analytics-source/links";

/**
 * A project's settings in two tabs: the project itself, and what it is connected to. The addresses
 * name the project, so the row is built here and not in the sidebar's table.
 */
export function SettingsTabs({ projectId }: { projectId: number }) {
  return (
    <ModuleTabs
      tabs={[
        { href: `/projects/${projectId}/settings`, label: "Project" },
        { href: connectionsHref(projectId), label: "Connections" },
      ]}
    />
  );
}
