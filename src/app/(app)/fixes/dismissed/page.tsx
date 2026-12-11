import { FixListPage } from "@/modules/fixes/components/list-page";

export const metadata = { title: "Dismissed fixes" };

export default async function DismissedFixesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <FixListPage tab="dismissed" searchParams={await searchParams} />;
}
