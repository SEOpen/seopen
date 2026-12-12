import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Tabs } from "./tabs";

const search = vi.hoisted(() => ({ value: "" }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/projects/7",
  useSearchParams: () => new URLSearchParams(search.value),
}));

// The real Link drops `prefetch` from its markup, so this one shows it.
vi.mock("next/link", () => ({
  default: ({ href, prefetch, children, "aria-current": current }: { href: string; prefetch?: boolean; children: ReactNode; "aria-current"?: "page" }) => (
    <a href={href} data-prefetch={String(prefetch)} aria-current={current}>
      {children}
    </a>
  ),
}));

const TABS = [
  { href: "/projects/7", label: "Overview" },
  { href: "/projects/7?view=keywords", label: "Keywords" },
];

const draw = (query: string) => {
  search.value = query;
  return renderToStaticMarkup(<Tabs tabs={TABS} param="view" />);
};

describe("Tabs with a query param", () => {
  it("marks the tab the query names, and only that one", () => {
    const html = draw("view=keywords");
    expect(html).toContain('href="/projects/7?view=keywords" data-prefetch="false" aria-current="page"');
    expect(html.match(/aria-current/g)).toHaveLength(1);
  });

  it("marks the first tab with no view, or one it doesn't know", () => {
    for (const query of ["", "view=nonsense"]) expect(draw(query)).toContain('href="/projects/7" data-prefetch="false" aria-current="page"');
  });

  it("uses each tab's href as written, so the view and the rest of the query stay behind", () => {
    const html = draw("view=keywords&run=1&q=coffee");
    expect(html).toContain('href="/projects/7" data-prefetch="false"');
    expect(html).not.toContain("run=1");
    expect(html).not.toContain("coffee");
  });
});
