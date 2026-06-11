import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/storage", async () => {
  const { fixtureMarketState } = await import("@/lib/fixtures/demoMarket");
  return {
    loadMarketState: vi.fn(async () => fixtureMarketState),
  };
});

import { GET as sourcesApiGET } from "@/app/api/sources/route";

describe("sources API report", () => {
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
});
