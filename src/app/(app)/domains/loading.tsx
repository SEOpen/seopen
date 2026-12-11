import { PageSkeleton } from "@/components/ui/page-skeleton";

/** Domain research opens on the project's own domain: its saved report, or the lookup that fills it. */
export default function Loading() {
  return <PageSkeleton tabs shape="report" />;
}
