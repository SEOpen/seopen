import { PageSkeleton } from "@/components/ui/page-skeleton";

/** The list of businesses: a table, with no tab row. */
export default function Loading() {
  return <PageSkeleton shape="table" />;
}
