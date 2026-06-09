import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CRON_REFRESH_PATH,
  CRON_REFRESH_SCHEDULE,
  CRON_REFRESH_TARGET_SCHEDULE,
  buildCronReadiness,
} from "@/lib/ingestion/status";
import { buildMigrationPlan, type DatabaseStatus } from "@/lib/db/migrations";

type VercelConfig = {
  crons?: Array<{
    path?: string;
    schedule?: string;
  }>;
};

function databaseStatus(): DatabaseStatus {
  return {
    target: "remote",
    envVar: "DATABASE_URL",
    configured: false,
    maskedUrl: null,
    connected: false,
    migrations: buildMigrationPlan(new Set()),
    overview: null,
  };
}

describe("Vercel production cron configuration", () => {
  it("registers the protected market refresh endpoint on the deployable schedule advertised by ingestion status", () => {
    const config = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")) as VercelConfig;

    expect(config.crons).toEqual([
      {
        path: CRON_REFRESH_PATH,
        schedule: CRON_REFRESH_SCHEDULE,
      },
    ]);
  });

  it("keeps the hourly target visible while the deployed schedule is plan-limited", () => {
    const readiness = buildCronReadiness(databaseStatus());

    expect(CRON_REFRESH_TARGET_SCHEDULE).toBe("0 * * * *");
    expect(readiness).toMatchObject({
      schedule: "0 0 * * *",
      targetSchedule: "0 * * * *",
      scheduleMatchesTarget: false,
      productionReady: false,
    });
    expect(readiness.missingRequirements).toContain("Vercel Pro plan for hourly cron");
  });
});
