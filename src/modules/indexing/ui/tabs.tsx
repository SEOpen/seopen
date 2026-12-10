import { moduleTabs } from "@/components/shell/nav-model";
import { ModuleTabs } from "@/components/ui/tabs";

/** Indexing's tab row, from the sidebar's table (src/components/shell/nav-model.ts). */
export function IndexingTabs() {
  return <ModuleTabs tabs={moduleTabs("/indexing")} />;
}
