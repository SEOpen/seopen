import { moduleTabs } from "@/components/shell/nav-model";
import { ModuleTabs } from "@/components/ui/tabs";

/** Analytics' tab row, from the sidebar's table (src/components/shell/nav-model.ts). */
export function AnalyticsTabs() {
  return <ModuleTabs tabs={moduleTabs("/analytics")} />;
}
