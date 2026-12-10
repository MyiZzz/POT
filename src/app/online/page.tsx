import { AppChrome } from "@/components/AppChrome";
import { OnlineAdvisorPanel } from "@/components/OnlineAdvisorPanel";
import { RefreshButton } from "@/components/RefreshButton";
import { resolveLocale } from "@/lib/i18n";
import {
  defaultCalibrationLedgerPath,
  readCalibrationReceipts,
  summarizeCalibrationReceipts,
} from "@/lib/online/calibrationLedger";
import { defaultEventsLedgerPath, readMarketEvents, summarizeMarketEvents } from "@/lib/online/eventMonitor";
import { buildOnlineHourlyPlan } from "@/lib/online/hourlyAdvisor";
import { loadMarketState } from "@/lib/storage";

export default async function OnlinePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const locale = resolveLocale(params);
  const state = await loadMarketState(true);
  const initialPlan = buildOnlineHourlyPlan(state, {
    capitalEx: 1000,
    goldBalance: 150_000,
    mode: "strict_tail_gate",
  });
  const calPath = defaultCalibrationLedgerPath();
  const initialCalibration = summarizeCalibrationReceipts(readCalibrationReceipts(calPath), calPath);
  const evtPath = defaultEventsLedgerPath();
  const initialEvents = summarizeMarketEvents(readMarketEvents(evtPath), evtPath);

  return (
    <AppChrome
      locale={locale}
      active="online"
      league={state.league}
      updatedAt={state.refreshedAt}
      actions={<RefreshButton locale={locale} />}
    >
      <OnlineAdvisorPanel
        initialPlan={initialPlan}
        initialCalibration={initialCalibration}
        initialEvents={initialEvents}
      />
    </AppChrome>
  );
}
