import { PageSkeleton } from "@/components/ui/page-skeleton";

/** A form: also what shows while the price of a brief is worked out, which can take a few seconds. */
export default function Loading() {
  return <PageSkeleton shape="form" />;
}
