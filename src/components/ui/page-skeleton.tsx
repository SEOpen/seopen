const bar = "rounded-sm bg-surface-2";

/** The tab row's place, the same height as the real one, for while the tabs or the page can't be drawn yet. */
export function TabsPlaceholder() {
  return <div className="mb-5 h-[39px] shadow-[inset_0_-1px_0_var(--color-line)]" />;
}

/**
 * What a page is shaped like, so its skeleton holds the place of what will load:
 *   report    a sentence, figures, then a table (most module pages).
 *   table     a toolbar and rows, with no figures (lists: saved lists, briefs, alerts, teardowns).
 *   form      titled cards of fields (settings, new project, guided setup).
 *   research  a search bar, then what a lookup shows (a lookup page before it has run).
 *   home      the summary panel, then panels in a grid, as the project home.
 */
export type PageShape = "report" | "table" | "form" | "research" | "home";

function Rows({ n = 6 }: { n?: number }) {
  return (
    <div className="flex flex-col divide-y divide-line-soft">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center justify-between gap-6 py-3">
          <div className={`h-4 w-64 max-w-[60%] ${bar}`} />
          <div className={`h-4 w-16 ${bar}`} />
        </div>
      ))}
    </div>
  );
}

/** The summary panel's place: the sentence, then its figures as one ruled band. */
function Summary() {
  return (
    <div className="panel @container overflow-clip">
      <div className="px-5 py-4">
        <div className={`h-6 w-[32rem] max-w-full ${bar}`} />
      </div>
      <div className="figure-board">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <div className={`h-4 w-20 ${bar}`} />
            <div className={`mt-2 h-[31px] w-24 ${bar}`} />
            <div className={`mt-1.5 h-[18px] w-28 max-w-full ${bar}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** A panel's place: its heading, then rows. */
function PanelRows({ n = 3, className }: { n?: number; className?: string }) {
  return (
    <div className={`panel px-5 pt-4 pb-2 ${className ?? ""}`}>
      <div className={`h-5 w-40 ${bar}`} />
      <div className="mt-2">
        <Rows n={n} />
      </div>
    </div>
  );
}

function Body({ shape }: { shape: PageShape }) {
  if (shape === "table") {
    return (
      <>
        <div className="flex items-center justify-between gap-4">
          <div className={`h-8 w-56 max-w-[60%] ${bar}`} />
          <div className={`h-8 w-24 ${bar}`} />
        </div>
        <div className="mt-4">
          <Rows n={8} />
        </div>
      </>
    );
  }
  if (shape === "form") {
    return (
      <div className="flex max-w-2xl flex-col gap-4">
        {[0, 1].map((card) => (
          <div key={card} className="panel px-4 py-4">
            <div className={`h-5 w-40 ${bar}`} />
            {[0, 1, 2].map((i) => (
              <div key={i} className="mt-4">
                <div className={`h-4 w-28 ${bar}`} />
                <div className={`mt-2 h-[38px] w-full ${bar}`} />
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  }
  if (shape === "research") {
    return (
      <>
        <div className="flex max-w-3xl gap-2">
          <div className={`h-[38px] flex-1 ${bar}`} />
          <div className={`h-[38px] w-28 ${bar}`} />
        </div>
        <div className="mt-6 grid gap-6 @3xl/main:grid-cols-2">
          {[0, 1].map((col) => (
            <div key={col}>
              <div className={`h-5 w-44 ${bar}`} />
              <div className="mt-3">
                <Rows n={3} />
              </div>
            </div>
          ))}
        </div>
      </>
    );
  }
  if (shape === "home") {
    return (
      <div className="flex flex-col gap-4">
        <Summary />
        <div className="grid gap-4 @5xl/main:grid-cols-3">
          <PanelRows n={4} className="@5xl/main:col-span-2" />
          <PanelRows n={3} />
        </div>
        <PanelRows n={5} />
      </div>
    );
  }
  return (
    <>
      <Summary />
      <div className="panel mt-6 px-5 py-2">
        <Rows />
      </div>
    </>
  );
}

/**
 * A page while it loads, in the shape of what is coming: title, tabs on a module with them, then the
 * body for its `shape`. Still, no shimmer. `header` off for a boundary inside a page whose title is
 * already showing. A Suspense fallback can't read the pathname, which suspends, so a module with tabs
 * asks for them in its own loading.tsx.
 */
export function PageSkeleton({ label = "Loading", header = true, tabs = false, shape = "report" }: { label?: string; header?: boolean; tabs?: boolean; shape?: PageShape }) {
  return (
    <div role="status" aria-label={label}>
      {header && (
        <div className="mb-5">
          <div className={`h-8 w-48 max-w-full ${bar}`} />
          <div className={`mt-2 h-4 w-72 max-w-full ${bar}`} />
        </div>
      )}
      {tabs && <TabsPlaceholder />}
      <Body shape={shape} />
    </div>
  );
}
