import { moduleTabs } from "@/components/shell/nav-model";
import { ModuleTabs } from "@/components/ui/tabs";

/** The Competitors pages: the project's own list, and what an agent wrote about any of them. */
export function CompetitorTabs() {
  return <ModuleTabs tabs={moduleTabs("/competitors")} />;
}
