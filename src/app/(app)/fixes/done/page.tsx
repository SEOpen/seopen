import { FixListPage } from "@/modules/fixes/components/list-page";

export const metadata = { title: "Finished fixes" };

export default async function FinishedFixesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <FixListPage tab="done" searchParams={await searchParams} />;
}
