import { describe, expect, it } from "vitest";
import { sourceHealthMarkdown } from "@/lib/reports/markdown";
import type { SourceHealth } from "@/lib/types";

function source(value: Partial<SourceHealth> & Pick<SourceHealth, "sourceId" | "status">): SourceHealth {
  return {
    sourceId: value.sourceId,
    status: value.status,
    lastCheckedAt: value.lastCheckedAt ?? "2026-06-14T00:00:00.000Z",
    freshnessMinutes: value.freshnessMinutes ?? null,
    rateLimitPolicy: value.rateLimitPolicy ?? "fixture",
    sampleItemCount: value.sampleItemCount ?? 0,
    errorMessage: value.errorMessage,
    endpoint: value.endpoint,
  };
}

describe("source health reports", () => {
  it("renders source validation action items for degraded, down, and disabled sources", () => {
    const markdown = sourceHealthMarkdown([
      source({ sourceId: "poe2scout", status: "ok", sampleItemCount: 12 }),
      source({ sourceId: "poe_ninja", status: "degraded", errorMessage: "HTTP 404" }),
      source({ sourceId: "poe2db", status: "down", errorMessage: "timeout" }),
      source({ sourceId: "ggg_cxapi", status: "disabled", errorMessage: "requires credentials" }),
    ]);

    expect(markdown).toContain("| poe2scout | ok |");
    expect(markdown).toContain("## Summary");
    expect(markdown).toContain("- ok: 1");
    expect(markdown).toContain("- degraded: 1");
    expect(markdown).toContain("- down: 1");
    expect(markdown).toContain("- disabled: 1");
    expect(markdown).toContain("## Action Items");
    expect(markdown).toContain("- Review poe_ninja degraded source health: HTTP 404");
    expect(markdown).toContain("- Review poe2db down source health: timeout");
    expect(markdown).toContain(
      "- ggg_cxapi is disabled; leave it disabled unless credentials, access terms, and ingestion scope are approved.",
    );
    expect(markdown).toContain("## Next Commands");
    expect(markdown).toContain("- npm run cli -- sources validate --format markdown");
    expect(markdown).toContain("- npm run cli -- data refresh --dry-run --format markdown");
    expect(markdown).toContain("- npm run cli -- ingestion status --format markdown");
  });

  it("escapes source health table cells without hiding action item details", () => {
    const markdown = sourceHealthMarkdown([
      source({
        sourceId: "poe|ninja",
        status: "degraded",
        lastCheckedAt: "2026-06-14T00:00:00.000Z\nretry",
        errorMessage: "HTTP 500 | upstream\nretry later",
      }),
    ]);

    expect(markdown).toContain("| poe\\|ninja | degraded | 2026-06-14T00:00:00.000Z retry | n/a | 0 | HTTP 500 \\| upstream retry later |");
    expect(markdown).toContain("- Review poe|ninja degraded source health: HTTP 500 | upstream\nretry later");
  });
});
