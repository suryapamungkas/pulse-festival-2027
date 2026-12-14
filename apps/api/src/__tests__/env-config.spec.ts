import { describe, expect, it } from "vitest";
import { resolveAllowedOrigins, resolveCookieSameSite } from "../infra/env";

describe("Production environment & cross-site cookie helpers", () => {
  it("uses SameSite=none in production when web and API hostnames differ", () => {
    expect(
      resolveCookieSameSite({
        NODE_ENV: "production",
        APP_URL: "https://pulse-festival-2027.vercel.app",
        API_URL: "https://pulse-api.up.railway.app",
        COOKIE_SAME_SITE: undefined,
      }),
    ).toBe("none");
  });

  it("uses SameSite=lax for local development or same-hostname production", () => {
    expect(
      resolveCookieSameSite({
        NODE_ENV: "development",
        APP_URL: "http://localhost:3000",
        API_URL: "http://localhost:4000",
        COOKIE_SAME_SITE: undefined,
      }),
    ).toBe("lax");

    expect(
      resolveCookieSameSite({
        NODE_ENV: "production",
        APP_URL: "https://pulsefestival.id",
        API_URL: "https://pulsefestival.id",
        COOKIE_SAME_SITE: undefined,
      }),
    ).toBe("lax");
  });

  it("respects explicit COOKIE_SAME_SITE override and parses comma-separated CORS_ORIGINS", () => {
    expect(
      resolveCookieSameSite({
        NODE_ENV: "production",
        APP_URL: "https://pulse-festival-2027.vercel.app",
        API_URL: "https://pulse-api.up.railway.app",
        COOKIE_SAME_SITE: "lax",
      }),
    ).toBe("lax");

    const prodOrigins = resolveAllowedOrigins({
      NODE_ENV: "production",
      APP_URL: "https://pulse-festival-2027.vercel.app/",
      CORS_ORIGINS: "https://pulse-festival-2027-git-main.vercel.app/, https://pulse-custom.id ",
    });
    expect(prodOrigins).toEqual([
      "https://pulse-festival-2027.vercel.app",
      "https://pulse-festival-2027-git-main.vercel.app",
      "https://pulse-custom.id",
    ]);
  });
});
