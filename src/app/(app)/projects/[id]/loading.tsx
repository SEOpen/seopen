import { PageSkeleton } from "@/components/ui/page-skeleton";

/** The project home's shape. Settings, Alerts and Guided setup have their own. */
export default function Loading() {
  return <PageSkeleton shape="home" />;
}
