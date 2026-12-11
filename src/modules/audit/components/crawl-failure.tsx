import { CheckFailureCallout } from "@/components/ui/check-failure-callout";
import { failureAgain, failureLink, withoutRetryAdvice, type CheckFailure } from "@/lib/check-failure";
import { plainCrawlFailure } from "@/lib/dataforseo/failure-copy";
import { formatDateTimeZoned, formatShortDate } from "@/lib/format";
import type { CrawlRow } from "../queries";

/**
 * The newest crawl failed: why, what the results on the page are from, and the way forward. A plain
 * function, called from the Overview and from Crawls, so both say it the same way. `retryHref` is
 * where a new crawl is started; the Crawls page passes none, because its form is on the page.
 * `rawErrors`: the stored error is for the people who run SEOpen; everyone else gets the plain wording.
 */
export function crawlFailureCallout({ newest, failure, crawl, rawErrors, timeZone, retryHref }: { newest: Pick<CrawlRow, "createdAt" | "error">; failure: CheckFailure; crawl: Pick<CrawlRow, "finishedAt"> | null; rawErrors: boolean; timeZone: string; retryHref?: string }) {
  const plain = plainCrawlFailure(newest.error);
  return (
    <CheckFailureCallout
      title={`Last crawl failed (${formatDateTimeZoned(newest.createdAt, timeZone)})`}
      reason={rawErrors && newest.error ? newest.error : failure.blocked ? withoutRetryAdvice(plain.message) : plain.message}
      from={crawl && `Results are from ${formatShortDate(crawl.finishedAt, timeZone)}.`}
      again={failureAgain(failure, null)}
      link={failure.retry ? (retryHref ? { label: "Start a new crawl", href: retryHref } : null) : failureLink(failure)}
    />
  );
}
