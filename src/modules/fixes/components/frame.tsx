import Link from "next/link";
import { moduleTabs } from "@/components/shell/nav-model";
import { ButtonLink } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Section } from "@/components/ui/section";
import { StatusLine } from "@/components/ui/status-line";
import { ModuleTabs } from "@/components/ui/tabs";
import { jobRhythmWords } from "@/lib/job-schedule";
import { rules } from "@/plan-policy/rules";
import { CHECKPOINTS } from "../results";

/** The tab row, from the sidebar's table (src/components/shell/nav-model.ts). */
export function FixesTabs() {
  return <ModuleTabs tabs={moduleTabs("/fixes")} />;
}

/**
 * Under the tabs of every Fixes page: where fixes come from and when they are next looked at. The
 * daily job keeps no record of its runs, so the line says when it runs, never when it last ran.
 * `more` is what only one tab has to add.
 */
export function FixesStatus({ searchConsole, timeZone, more }: { searchConsole: boolean; timeZone: string; more?: string | null }) {
  return <StatusLine items={[searchConsole ? "From the site audit and Search Console" : "From the site audit", `Checked ${jobRhythmWords("fixes.daily", timeZone).replace(/^Daily/, "daily")}`, more]} />;
}

/**
 * Search Console isn't connected. Fixes still come from the audit, but nothing found in Search
 * Console is listed and no change can be measured, so the page says so once, with the way to connect.
 */
export function SearchConsoleNotice({ connected }: { connected: boolean }) {
  if (connected) return null;
  return (
    <div className="mb-5">
      <Callout title="Search Console isn't connected">
        Fixes from the site audit still show here. Search Console adds the pages that lose clicks or sit just off page one, and it is where the before and after numbers of a change come from.{" "}
        <Link href="/gsc" className="font-medium text-accent underline-offset-3 hover:underline">
          Connect Search Console
        </Link>
      </Callout>
    </div>
  );
}

/** A plan without the before and after reports, on a tab that would show them: what they are, and where to get them. */
export function ReportsLocked() {
  return (
    <Section title="What the fixes did">
      <p className="mb-3 max-w-[72ch] text-sm text-secondary">
        Before and after reports at {CHECKPOINTS.slice(0, -1).join(", ")} and {CHECKPOINTS.at(-1)} days are on the Starter plan and up. They&apos;re already being measured, so upgrading shows them straight away.
      </p>
      {rules.plansHref && (
        <ButtonLink href={rules.plansHref} size="sm">
          See plans
        </ButtonLink>
      )}
    </Section>
  );
}
