/**
 * The sidebar's width, chosen once and remembered in this browser. SIDEBAR_SCRIPT runs in <head>
 * before first paint and sets `data-sidebar` on <html>, so a collapsed sidebar never flashes open. The
 * `rail:` variant in globals.css reads it. With no choice made it is full from lg and a rail from md
 * to lg. Below md the sidebar is a drawer, which is always full.
 */
export const SIDEBAR_KEY = "seopen_sidebar";
const EVENT = "seopen-sidebar";
const NARROW = "(min-width: 48rem) and (max-width: 63.98rem)";

export const SIDEBAR_SCRIPT = `try{var s=localStorage.getItem("${SIDEBAR_KEY}");if(s==="rail"||s==="full")document.documentElement.dataset.sidebar=s}catch(e){}`;

export function isSidebarRail(): boolean {
  const pref = document.documentElement.dataset.sidebar;
  return pref === "rail" || (pref !== "full" && matchMedia(NARROW).matches);
}

export function setSidebarRail(rail: boolean) {
  const pref = rail ? "rail" : "full";
  document.documentElement.dataset.sidebar = pref;
  try {
    localStorage.setItem(SIDEBAR_KEY, pref);
  } catch {
    // Private windows can refuse storage; the choice still holds until this page is left.
  }
  window.dispatchEvent(new Event(EVENT));
}

/**
 * The groups someone folded on a short window, remembered in this browser as a JSON list of their
 * labels. The group holding the current page shows either way. Read through useSyncExternalStore, so
 * the server and the first paint both see none folded and the saved choice follows without an effect.
 */
export const NAV_FOLDED_KEY = "seopen_nav_folded";
const NAV_FOLDED_EVENT = "seopen-nav-folded";

/** The saved list as stored: a string, so two reads of an unchanged choice are the same value. */
export function navFoldedSnapshot(): string {
  try {
    return localStorage.getItem(NAV_FOLDED_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

/** The labels in a saved list; anything unreadable is no choice. Pure. */
export function parseNavFolded(raw: string): string[] {
  try {
    const saved: unknown = JSON.parse(raw);
    return Array.isArray(saved) ? saved.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function setNavFolded(folded: readonly string[]) {
  try {
    localStorage.setItem(NAV_FOLDED_KEY, JSON.stringify(folded));
  } catch {
    // Private windows can refuse storage, and then a folded group opens again on the next render.
  }
  window.dispatchEvent(new Event(NAV_FOLDED_EVENT));
}

export function subscribeNavFolded(onChange: () => void) {
  window.addEventListener(NAV_FOLDED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(NAV_FOLDED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function subscribeSidebar(onChange: () => void) {
  const narrow = matchMedia(NARROW);
  window.addEventListener(EVENT, onChange);
  narrow.addEventListener("change", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    narrow.removeEventListener("change", onChange);
  };
}
