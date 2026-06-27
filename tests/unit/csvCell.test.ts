import { describe, expect, it } from "vitest";

import { csvCell } from "@/lib/reports/csvCell";

describe("csvCell", () => {
  it("quotes CSV text and neutralizes spreadsheet formulas", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('a "quote"\nand comma,')).toBe('"a ""quote""\nand comma,"');
    expect(csvCell("=2+3")).toBe("'=2+3");
    expect(csvCell("+asset")).toBe("'+asset");
    expect(csvCell("-asset")).toBe("'-asset");
    expect(csvCell("@asset")).toBe("'@asset");
    expect(csvCell("\tasset")).toBe("'\tasset");
    expect(csvCell(-1)).toBe("-1");
    expect(csvCell(null)).toBe("");
  });
});
