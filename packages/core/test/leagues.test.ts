import { describe, it, expect } from "vitest";
import { getLeague, isKnownLeague, allLeagueSlugs, suggestLeague } from "../src/leagues.js";

describe("leagues registry", () => {
  it("maps slugs to the verified ESPN identifiers", () => {
    expect(getLeague("epl")?.espn).toBe("eng.1");
    expect(getLeague("bl1")?.espn).toBe("ger.1");
    expect(getLeague("laliga")?.espn).toBe("esp.1");
    expect(getLeague("seriea")?.espn).toBe("ita.1");
    expect(getLeague("ligue1")?.espn).toBe("fra.1");
    expect(getLeague("ucl")?.espn).toBe("uefa.champions");
    expect(getLeague("mls")?.espn).toBe("usa.1");
    expect(getLeague("wc")?.espn).toBe("fifa.world");
  });

  it("knows valid slugs and rejects unknown ones", () => {
    expect(isKnownLeague("epl")).toBe(true);
    expect(isKnownLeague("nope")).toBe(false);
    expect(allLeagueSlugs()).toContain("wc");
  });

  it("suggests the nearest slug for a typo", () => {
    expect(suggestLeague("eps")).toBe("epl");
    expect(suggestLeague("bl")).toBe("bl1");
    expect(suggestLeague("laliaga")).toBe("laliga");
  });

  it("returns undefined when nothing is close", () => {
    expect(suggestLeague("zzzzzzzz")).toBeUndefined();
  });
});
