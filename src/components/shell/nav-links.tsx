import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  ClipboardList,
  Coins,
  FilePenLine,
  FileSearch,
  FileText,
  Globe,
  LayoutDashboard,
  LayoutGrid,
  Link2,
  Lock,
  MapPin,
  MessageSquareQuote,
  Plug,
  ScanSearch,
  Settings,
  Sparkles,
  Swords,
  Telescope,
  TrendingUp,
  UserRoundPlus,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { NavGroup, NavIconKey } from "./nav-model";

export const ICONS: Record<NavIconKey, LucideIcon> = {
  all: LayoutGrid,
  overview: LayoutDashboard,
  rank: TrendingUp,
  audit: ClipboardList,
  gsc: FileSearch,
  ga4: BarChart3,
  ai: MessageSquareQuote,
  mcp: Plug,
  fixes: Wrench,
  indexing: ScanSearch,
  googleAi: Sparkles,
  competitors: Swords,
  briefs: FileText,
  refresh: FilePenLine,
  local: MapPin,
  backlinks: Link2,
  settings: Settings,
  alerts: Bell,
  keywords: Telescope,
  domains: Globe,
  workspaces: LayoutGrid,
  users: Users,
  waitlist: UserRoundPlus,
  health: Activity,
  spend: Coins,
  runbook: BookOpen,
};

export const focusRing = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";
export const rowClass = cn("flex h-8 items-center gap-2.5 rounded-md px-2 text-sm transition-colors duration-[120ms] ease-instrument rail:justify-center rail:px-0", focusRing);
export const idle = "text-secondary hover:bg-tile hover:text-fg";
/** The selected row: one step above hover, with the blue square. */
export const current = "bg-surface-2 font-medium text-fg";
/** An icon only on the 56px rail, where it is the row's one label. The full sidebar is words, as the kit draws it. */
export const railIcon = "hidden size-4 shrink-0 rail:block";

/** The small blue square on the selected row. The rail has its blue icon instead. */
export function RowMark({ active }: { active?: boolean }) {
  return active ? <span aria-hidden className="size-1.5 shrink-0 rounded-[1px] bg-accent-fill rail:hidden" /> : null;
}

/**
 * A module the plan doesn't include, marked on its row before a click finds out. A lock, not the words:
 * a label as long as "Keyword research" leaves no room for them in the sidebar. The words are its name,
 * and the row's tooltip. The rail has no room for either.
 */
function PlanMark({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <span className="ml-auto flex shrink-0 items-center rail:hidden">
      <Lock aria-hidden className="size-3.5 text-muted" strokeWidth={1.5} />
      <span className="sr-only">{text}</span>
    </span>
  );
}

/** A row's tooltip: its label, and the plan mark when it has one. */
const rowTitle = (item: NavGroup["items"][number]) => (item.badge ? `${item.label} (${item.badge})` : item.label);

/**
 * Folding, on a short window only (`short:`, under 1140px tall from md up, where the full list doesn't fit): a group's heading becomes a
 * button, and a group someone folded shows no rows, so the column can be kept from scrolling. `closed`
 * is the groups folded; every group is open until someone folds it, and the group with the current
 * page shows whatever was chosen. On a taller window, on the rail and in the phone drawer every group
 * shows and the heading is plain text.
 */
export interface NavFold {
  closed: ReadonlySet<string>;
  /** Absent on a still picture of the sidebar: the headings show which groups are folded and do nothing. */
  toggle?: (label: string) => void;
  /** Fold whatever the window's height: a sidebar drawn inside a frame shorter than the window, as the site's app mockups are. */
  always?: boolean;
}

/** A group's heading where groups fold: a button, or on a still picture of the sidebar the same words and chevron with nothing to press. */
function FoldHeading({ label, shown, listId, fold }: { label: string; shown: boolean; listId?: string; fold: NavFold }) {
  const shownAs = cn("-mx-1 hidden h-5 flex-1 items-center justify-between rounded-sm px-1 text-left rail:hidden", fold.always ? "md:flex" : "short:flex");
  const chevron = <ChevronDown aria-hidden className={cn("size-3.5 transition-transform duration-[120ms] ease-instrument", !shown && "-rotate-90")} strokeWidth={1.5} />;
  const toggle = fold.toggle;
  if (!toggle) {
    return (
      <span className={shownAs}>
        {label}
        {chevron}
      </span>
    );
  }
  return (
    <button type="button" onClick={() => toggle(label)} aria-expanded={shown} aria-controls={listId} className={cn(shownAs, "cursor-pointer hover:text-fg", focusRing)}>
      {label}
      {chevron}
    </button>
  );
}

/** The sidebar's rows. In their own file so the marketing site's app mockups draw the same rows without the sidebar's client code. */
export function NavLinks({ groups, label = "Main", onOpen, fold }: { groups: NavGroup[]; label?: string; /** Rows become buttons that call this, not links: the site's working demo. */ onOpen?: (item: NavGroup["items"][number]) => void; fold?: NavFold }) {
  return (
    // Tighter from md, so the whole column fits a laptop window about 900px tall; the phone drawer keeps the
    // room for thumbs.
    // A labelled group is a section: its heading, then its rows on a hairline guide. The rail drops both.
    <nav aria-label={label} className={cn("flex flex-col gap-5 md:gap-3", fold?.always ? "md:gap-1.5" : "short:gap-1.5")}>
      {groups.map((g, i) => {
        // A group holding the current page never folds away, whatever was chosen.
        const shown = !fold || !g.label || !fold.closed.has(g.label) || g.items.some((item) => item.active);
        const listId = g.label ? `nav-${g.label.toLowerCase().replace(/\W+/g, "-")}` : undefined;
        return (
          <div key={g.label ?? i}>
            {g.label && (
              <div className={cn("mb-1 flex h-5 items-center px-2 text-xs font-medium text-muted rail:mb-0 rail:h-2 rail:px-0", fold?.always ? "md:mb-0.5" : "short:mb-0.5")}>
                {fold ? (
                  <>
                    {/* Plain text on a tall window, where nothing folds; the button takes its place on a short one. */}
                    <span className={cn("rail:sr-only", fold.always ? "md:hidden" : "short:hidden")}>{g.label}</span>
<FoldHeading label={g.label} shown={shown} listId={listId} fold={fold} />
                  </>
                ) : (
                  <span className="rail:sr-only">{g.label}</span>
                )}
                <span aria-hidden className="hidden h-px w-full bg-line-soft rail:block" />
              </div>
            )}
            <ul id={listId} className={cn("flex flex-col gap-0.5 md:gap-px", g.label && "ml-3 border-l border-tick pl-1.5 rail:ml-0 rail:border-l-0 rail:pl-0", !shown && (fold?.always ? "md:hidden rail:flex" : "short:hidden rail:flex"))}>
              {g.items.map((item) => {
                const Icon = ICONS[item.icon];
                if (onOpen) {
                  return (
                    <li key={item.label}>
                      <button type="button" onClick={() => onOpen(item)} title={rowTitle(item)} aria-current={item.active ? "page" : undefined} className={cn(rowClass, "w-full cursor-pointer text-left", item.active ? current : idle)}>
                        <RowMark active={item.active} />
                        <Icon aria-hidden className={cn(railIcon, item.active && "text-accent")} strokeWidth={1.5} />
                        <span className="min-w-0 truncate rail:sr-only">{item.label}</span>
                        <PlanMark text={item.badge} />
                      </button>
                    </li>
                  );
                }
                return (
                  <li key={item.label}>
                    {/* prefetch off: opening /projects/<id> switches the project cookie, so a prefetch must never reach it. */}
                    <Link href={item.href} prefetch={false} title={rowTitle(item)} aria-current={item.active ? "page" : undefined} className={cn(rowClass, item.active ? current : idle)}>
                      <RowMark active={item.active} />
                      <Icon aria-hidden className={cn(railIcon, item.active && "text-accent")} strokeWidth={1.5} />
                      <span className="min-w-0 truncate rail:sr-only">{item.label}</span>
                      <PlanMark text={item.badge} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
