import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { QuantSignalBacktestStats } from "@/lib/quant/backtest";
import { QUANT_SIGNAL_FAMILIES, QUANT_SIGNAL_LABELS } from "@/lib/quant/signals";

const { getDashboardDataMock } = vi.hoisted(() => ({
  getDashboardDataMock: vi.fn(),
}));

vi.mock("@/components/AppChrome", async () => {
  const { createElement } = await import("react");
  return {
    AppChrome: ({ children }: { children: React.ReactNode }) => createElement("main", null, children),
  };
});

vi.mock("@/components/BacktestSummary", async () => {
  const { createElement } = await import("react");
  return {
    BacktestSummary: () => createElement("section", null, "backtest summary"),
  };
});

vi.mock("@/components/PriceChart", async () => {
  const { createElement } = await import("react");
  return {
    PriceChart: () => createElement("div", null, "price chart"),
  };
});

vi.mock("@/components/RefreshButton", async () => {
  const { createElement } = await import("react");
  return {
    RefreshButton: () => createElement("button", null, "refresh"),
  };
});

vi.mock("@/components/RouteGraphAuditSummary", async () => {
  const { createElement } = await import("react");
  return {
    RouteGraphAuditPanel: () => createElement("section", null, "graph audit"),
  };
});

vi.mock("@/components/SourceHealthPanel", async () => {
  const { createElement } = await import("react");
  return {
    SourceHealthPanel: () => createElement("section", null, "source health"),
  };
});

vi.mock("@/lib/dashboard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/dashboard")>();
  return {
    ...actual,
    getDashboardData: getDashboardDataMock,
  };
});

import DashboardPage from "@/app/page";

const zeroStats: QuantSignalBacktestStats = {
  count: 0,
  winRate: 0,
  averageReturn: 0,
  medianReturn: 0,
  liquidityImpactProxy: 0,
  falsePositiveRateProxy: 0,
};

describe("dashboard page", () => {
  it("renders an empty strategy state inside the first-screen dashboard table", async () => {
    getDashboardDataMock.mockResolvedValue({
      state: {
        league: "Runes of Aldur",
        realm: "poe2",
        refreshedAt: "2026-06-25T19:00:00.000Z",
        snapshots: [{
          capturedAt: "2026-06-25T19:00:00.000Z",
        }],
        sourceHealth: [
          { sourceId: "poe2scout", status: "ok" },
          { sourceId: "poe_ninja", status: "degraded" },
        ],
      },
      strategies: [],
      dryRun: {
        graphAudit: {},
        graphAuditGuide: {},
        nextValidationTarget: "2026-06-25T20:00:00.000Z",
        notes: [],
      },
      backtest: {
        equityCurve: [],
      },
      ingestion: {
        cache: {
          freshness: { status: "fresh" },
          ageMinutes: 5,
        },
        database: {
          configured: false,
        },
        sync: null,
        databaseTargets: {
          remote: { overview: null },
          local: { overview: null },
        },
      },
      quantReport: {
        signals: [],
        byLabel: Object.fromEntries(QUANT_SIGNAL_LABELS.map((label) => [label, 0])),
        byFamily: Object.fromEntries(QUANT_SIGNAL_FAMILIES.map((family) => [family, 0])),
      },
      quantBacktest: {
        winRate: 0,
        falsePositiveRateProxy: 0,
        byFamily: Object.fromEntries(QUANT_SIGNAL_FAMILIES.map((family) => [family, zeroStats])),
        byLabel: Object.fromEntries(QUANT_SIGNAL_LABELS.map((label) => [label, zeroStats])),
        byCategory: {},
        equityCurve: [],
        notes: ["No replay evidence."],
      },
    });

    const element = await DashboardPage({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(element);

    expect(html).toContain("Top manual strategy candidates");
    expect(html).toContain("<td colSpan=\"6\">No candidate passes the selected filters.</td>");
    expect(html).toContain("<td colSpan=\"6\">No quant replay category evidence available</td>");
    expect(html).toContain("<td colSpan=\"5\">No quant signal alerts available</td>");
  });
});
