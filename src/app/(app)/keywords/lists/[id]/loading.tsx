import { PageSkeleton } from "@/components/ui/page-skeleton";

/** One saved list's page has no tabs, unlike the rest of Keyword research: a sentence, figures, then its keywords. */
export default function Loading() {
  return <PageSkeleton shape="report" />;
}
