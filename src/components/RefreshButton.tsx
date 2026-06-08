"use client";

import { RefreshCcw } from "lucide-react";
import { useState } from "react";
import type { Locale } from "@/lib/i18n";
import { uiText } from "@/lib/i18n";

export function RefreshButton({ locale }: { locale: Locale }) {
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const t = uiText[locale];

  async function refresh() {
    setState("loading");
    try {
      const response = await fetch("/api/refresh", { method: "POST" });
      if (!response.ok) {
        throw new Error("Refresh failed");
      }
      setState("done");
      window.location.reload();
    } catch {
      setState("error");
    }
  }

  return (
    <button className="iconButton" type="button" onClick={refresh} disabled={state === "loading"} title={t.refreshMarketData}>
      <RefreshCcw aria-hidden size={16} />
      <span>{state === "loading" ? t.refreshing : state === "error" ? t.retry : t.refresh}</span>
    </button>
  );
}
