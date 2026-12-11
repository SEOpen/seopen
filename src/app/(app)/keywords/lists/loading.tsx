import { PageSkeleton } from "@/components/ui/page-skeleton";

/** Saved lists opens on a table of lists, not on the lookup form its sibling tabs have. */
export default function Loading() {
  return <PageSkeleton tabs shape="table" />;
}
