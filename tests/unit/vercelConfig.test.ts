import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CRON_REFRESH_PATH, CRON_REFRESH_SCHEDULE } from "@/lib/ingestion/status";

type VercelConfig = {
  crons?: Array<{
    path?: string;
    schedule?: string;
  }>;
};

describe("Vercel production cron configuration", () => {
  it("registers the protected market refresh endpoint on the hourly schedule advertised by ingestion status", () => {
    const config = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")) as VercelConfig;

    expect(config.crons).toEqual([
      {
        path: CRON_REFRESH_PATH,
        schedule: CRON_REFRESH_SCHEDULE,
      },
    ]);
  });
});
