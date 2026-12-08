import { Resolver } from "node:dns/promises";

/**
 * Whether a project's domain has a website address in DNS, so a mistyped domain is caught when the
 * project is made instead of by its first site audit failing ("Domain Not Found"). It asks for the
 * domain and its www. name, IPv4 and IPv6, and says "missing" only when every answer is that the name
 * or its address doesn't exist. A timeout or a resolver error is "unknown", which lets the project
 * through: a DNS problem on this server is no reason to refuse someone's site.
 */
export type DomainCheck = "exists" | "missing" | "unknown";

/** The answers that mean the name has no address, as opposed to a lookup that failed. */
const NO_ADDRESS = new Set(["ENOTFOUND", "ENODATA"]);

/** The calls this check makes, so a test can answer them. */
export interface AddressResolver {
  resolve4(hostname: string): Promise<string[]>;
  resolve6(hostname: string): Promise<string[]>;
}

const resolver = (): AddressResolver => new Resolver({ timeout: 2000, tries: 2 });

export async function checkDomainExists(domain: string, dns: AddressResolver = resolver()): Promise<DomainCheck> {
  const names = domain.startsWith("www.") ? [domain] : [domain, `www.${domain}`];
  const answers = await Promise.allSettled(names.flatMap((name) => [dns.resolve4(name), dns.resolve6(name)]));
  if (answers.some((a) => a.status === "fulfilled" && a.value.length > 0)) return "exists";
  const noAddress = answers.every((a) => a.status === "fulfilled" || NO_ADDRESS.has((a.reason as NodeJS.ErrnoException)?.code ?? ""));
  return noAddress ? "missing" : "unknown";
}

/** What the user sees when the domain has no address. */
export const domainMissingMessage = (domain: string) => `We couldn't find ${domain}. Check the spelling, and that the site is live.`;
