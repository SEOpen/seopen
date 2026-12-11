import Link from "next/link";
import type { ReactNode } from "react";

const LINK = "text-accent underline-offset-2 hover:underline";

/** A plain anchor for a card on the same page: Next's Link ignores a click to the hash already in the URL. */
function Where({ href, children }: { href: string; children: ReactNode }) {
  return href.startsWith("#") ? (
    <a href={href} className={LINK}>
      {children}
    </a>
  ) : (
    <Link href={href} className={LINK}>
      {children}
    </Link>
  );
}

/**
 * One integration: what it's connected to, or where to connect it. `reconnect`: it's mapped, but the account
 * has to be connected again before it updates. An archived project has no module pages to send anyone to, so
 * `connectHref` is null there and the same words stand without a link. On the Connections tab it is the id of
 * the card that connects it.
 */
export function Integration({ name, connected, connectHref, reconnect = false }: { name: string; connected: string | null; connectHref: string | null; reconnect?: boolean }) {
  let value: ReactNode = "Not connected";
  if (connected && reconnect) {
    value = (
      <>
        {connected} ·{" "}
        {connectHref ? (
          <Where href={connectHref}>Reconnect needed</Where>
        ) : (
          <span className="text-bad">Reconnect needed</span>
        )}
      </>
    );
  } else if (connected) value = connected;
  else if (connectHref)
    value = <Where href={connectHref}>Connect</Where>;
  return (
    <div className="flex justify-between gap-3">
      <dt className="shrink-0 text-muted">{name}</dt>
      <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{value}</dd>
    </div>
  );
}
