import { PageSkeleton } from "@/components/ui/page-skeleton";

/** A business's pages have their own tab row, which the list above them doesn't. */
export default function Loading() {
  return <PageSkeleton tabs />;
}
