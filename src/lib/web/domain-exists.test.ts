import { describe, expect, it } from "vitest";
import { checkDomainExists, type AddressResolver } from "./domain-exists";

const fail = (code: string) => Promise.reject(Object.assign(new Error(code), { code }));

/** A resolver that answers from a table: an address list, or an error code. */
function dns(table: Record<string, { a?: string[] | string; aaaa?: string[] | string }>): AddressResolver {
  const answer = (v: string[] | string | undefined) => (Array.isArray(v) ? Promise.resolve(v) : fail(v ?? "ENOTFOUND"));
  return {
    resolve4: (name) => answer(table[name]?.a),
    resolve6: (name) => answer(table[name]?.aaaa),
  };
}

describe("checkDomainExists", () => {
  it("finds a domain with an address on the name itself or on www.", async () => {
    expect(await checkDomainExists("example.com", dns({ "example.com": { a: ["93.184.215.14"] } }))).toBe("exists");
    expect(await checkDomainExists("example.com", dns({ "www.example.com": { aaaa: ["2606:2800::1"] } }))).toBe("exists");
  });

  it("calls a name missing only when every answer says there's no address", async () => {
    expect(await checkDomainExists("mistyped-site.com", dns({}))).toBe("missing");
    // The name exists but has no web address, such as a domain used only for email.
    expect(await checkDomainExists("mail-only.com", dns({ "mail-only.com": { a: "ENODATA", aaaa: "ENODATA" } }))).toBe("missing");
  });

  it("lets a project through when the lookup itself fails", async () => {
    expect(await checkDomainExists("example.com", dns({ "example.com": { a: "ETIMEOUT", aaaa: "ETIMEOUT" } }))).toBe("unknown");
    expect(await checkDomainExists("example.com", dns({ "example.com": { a: "ESERVFAIL" } }))).toBe("unknown");
  });

  it("asks only the name itself when it already starts with www.", async () => {
    const asked: string[] = [];
    const spy: AddressResolver = {
      resolve4: (n) => (asked.push(n), fail("ENOTFOUND")),
      resolve6: (n) => (asked.push(n), fail("ENOTFOUND")),
    };
    await checkDomainExists("www.example.org", spy);
    expect([...new Set(asked)]).toEqual(["www.example.org"]);
  });
});
