import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/storage", async () => {
  const { fixtureMarketState } = await import("@/lib/fixtures/demoMarket");
  return {
    loadMarketState: vi.fn(async () => fixtureMarketState),
  };
});

vi.mock("@/lib/sources", () => ({
  validateSources: vi.fn(async () => [
    {
      sourceId: "poe2scout-live",
      status: "ok",
      lastCheckedAt: "2026-06-12T00:00:00.000Z",
      freshnessMinutes: 5,
      sampleItemCount: 10,
    },
  ]),
}));

import { GET as sourcesApiGET } from "@/app/api/sources/route";

describe("sources API report", () => {
  it.each([
    ["cached", "format=json", "poe2scout"],
    ["live", "live=1&format=json", "poe2scout-live"],
  ])("returns %s source health as a bare JSON array", async (_mode, query, sourceId) => {
    const response = await sourcesApiGET(new NextRequest(`https://pot.test/api/sources?${query}`));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(Array.isArray(body)).toBe(true);
    expect(body).toContainEqual(expect.objectContaining({ sourceId }));
  });

  it("rejects unknown source report formats", async () => {
    const response = await sourcesApiGET(new NextRequest("https://pot.test/api/sources?live=1&format=yaml"));
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      ok: false,
      error: "unknown_format",
      format: "yaml",
      supportedFormats: ["json", "markdown", "md", "csv"],
    });
  });

  it("returns cached source health as markdown", async () => {
    const response = await sourcesApiGET(new NextRequest("https://pot.test/api/sources?format=markdown"));
    const markdown = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/markdown");
    expect(response.headers.get("content-disposition")).toContain("source-health.md");
    expect(markdown).toContain("# Source Health");
    expect(markdown).toContain("| source | status |");
    expect(markdown).toContain("poe2scout");
  });

  it("exports cached source health as CSV", async () => {
    const response = await sourcesApiGET(new NextRequest("https://pot.test/api/sources?format=csv"));
    const csv = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(response.headers.get("content-disposition")).toContain("source-health.csv");
    expect(csv.split("\n")[0]).toBe("source_id,status,last_checked_at,freshness_minutes,sample_item_count,error_message");
    expect(csv).toContain("poe2scout");
    expect(csv).not.toMatch(/postgres:\/\//);
    expect(csv).not.toContain("password");
  });

  it("exports live source health as CSV when requested", async () => {
    const response = await sourcesApiGET(new NextRequest("https://pot.test/api/sources?live=1&format=csv"));
    const csv = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(response.headers.get("content-disposition")).toContain("source-health.csv");
    expect(csv).toContain("poe2scout-live");
  });
});
