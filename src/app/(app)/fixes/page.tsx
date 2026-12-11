import { redirect } from "next/navigation";
import { FIX_TABS } from "@/modules/fixes/brief";
import { FixListPage } from "@/modules/fixes/components/list-page";

export const metadata = { title: "Fixes" };

export default async function FixesPage({ searchParams }: PageProps<"/fixes">) {
  const sp = await searchParams;
  // Each state was a `?status=` view of this page before it had tabs. Old links, such as one in an alert email, still open the right list.
  const old = FIX_TABS.find((t) => t.key !== "open" && t.key === sp.status);
  if (old) redirect(old.href);
  return <FixListPage tab="open" searchParams={sp} />;
}
