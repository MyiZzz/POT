import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PriceChart } from "@/components/PriceChart";

describe("PriceChart", () => {
  it("renders accessible svg marks for chart data", () => {
    const html = renderToStaticMarkup(
      createElement(PriceChart, {
        label: "Hourly price",
        data: [
          { time: "2026-06-25T00:00:00.000Z", equityEx: 1 },
          { time: "2026-06-25T01:00:00.000Z", equityEx: 1.25 },
          { time: "2026-06-25T02:00:00.000Z", equityEx: 1.1 },
        ],
      }),
    );

    expect(html).toContain("class=\"priceChart\"");
    expect(html).toContain("role=\"img\"");
    expect(html).toContain("aria-label=\"Hourly price\"");
    expect(html).toContain("<polyline");
    expect(html.match(/<circle/g)).toHaveLength(3);
  });

  it("renders an empty state when chart data is unavailable", () => {
    const html = renderToStaticMarkup(createElement(PriceChart, { data: [] }));

    expect(html).toContain("class=\"emptyChart\"");
    expect(html).toContain("No chart data");
  });
});
