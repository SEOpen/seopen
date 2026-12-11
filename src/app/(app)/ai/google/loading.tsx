import { PageSkeleton } from "@/components/ui/page-skeleton";

/** Google AI is its own sidebar row with no tab row, so it doesn't take the AI pages' skeleton with tabs. */
export default function Loading() {
  return <PageSkeleton />;
}
