import { afterEach, expect, it, vi } from "vitest";

vi.mock("@sentry/nextjs", () => ({ withSentryConfig: (config: unknown) => config }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it.each(["true", "false"])("bounds static bundle fetches when NEXT_R2=%s", async (enabled) => {
  vi.stubEnv("NEXT_R2", enabled);
  const { default: config } = await import("../../next.config");
  const headers = await config.headers!();
  const csp = headers.flatMap((rule) => rule.headers).find((h) => h.key === "Content-Security-Policy");
  const sources = csp?.value.split("; ").find((rule) => rule.startsWith("connect-src "))?.split(" ");
  expect(sources?.filter((url) => url.includes("assets-aipit"))).toEqual(
    enabled === "true" ? ["https://assets-aipit.tsilva.eu/site-assets/next/_next/static/"] : [],
  );
});
