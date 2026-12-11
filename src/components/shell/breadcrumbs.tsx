"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, use } from "react";
import { projectIdFromPath } from "@/lib/project-cookie";
import type { ShellData } from "@/lib/shell";
import { breadcrumbs, pageProjectId, resolveCurrentId } from "./nav-model";
import { useShownProject } from "./shown-project";

/**
 * Where the page is, above its title: the project, the section and the tab. The project's name is
 * otherwise only in the sidebar's switcher, which is one letter on the rail and out of sight in the
 * phone drawer. It reads the shell's one promise and the pathname, so it needs the Suspense the layout gives it.
 */
export function Breadcrumbs({ shell }: { shell: Promise<ShellData> }) {
  const data = use(shell);
  const pathname = usePathname();
  const known = useShownProject();
  const ids = data.projects.map((p) => p.id);
  const currentId = resolveCurrentId(ids, { path: projectIdFromPath(pathname), known, server: data.currentId });
  const pageId = pageProjectId(pathname, ids, currentId);
  const project = data.projects.find((p) => p.id === pageId) ?? null;
  const trail = breadcrumbs(pathname, project);
  if (!trail.length) return null;
  return (
    <nav aria-label="Breadcrumb" className="mb-2 text-xs text-muted">
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        {trail.map((c, i) => (
          <Fragment key={`${c.label}-${i}`}>
            {i > 0 && (
              <li aria-hidden className="text-disabled">
                /
              </li>
            )}
            <li className="min-w-0 [overflow-wrap:anywhere]">
              {c.href ? (
                // prefetch off: opening /projects/<id> switches the project cookie, so a prefetch must never reach it.
                <Link href={c.href} prefetch={false} className="rounded-sm underline-offset-3 hover:text-fg hover:underline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent">
                  {c.label}
                </Link>
              ) : (
                <span aria-current="page" className="text-secondary">
                  {c.label}
                </span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
