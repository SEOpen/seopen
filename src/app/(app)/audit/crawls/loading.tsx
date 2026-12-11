import { PageSkeleton } from "@/components/ui/page-skeleton";

/** Crawls is two cards of controls and a list, not a sentence and figures. */
export default function Loading() {
  return <PageSkeleton tabs shape="form" label="Loading crawls" />;
}
