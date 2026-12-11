import { FixListPage } from "@/modules/fixes/components/list-page";

export const metadata = { title: "Fixes being checked" };

export default async function CheckingFixesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <FixListPage tab="checking" searchParams={await searchParams} />;
}
