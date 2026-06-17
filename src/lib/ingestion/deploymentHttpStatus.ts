export const VERCEL_DEPLOYMENT_DISABLED_BLOCKER = "Vercel deployment disabled";
export const VERCEL_FAIR_USE_BLOCKER = "Vercel fair-use block";

export function isVercelDeploymentDisabled(text: string | null | undefined): boolean {
  return text?.includes("DEPLOYMENT_DISABLED") === true;
}

export function isVercelFairUseBlocked(text: string | null | undefined): boolean {
  const normalized = text?.toLowerCase() ?? "";
  return normalized.includes("fair use") && normalized.includes("blocked");
}

export function vercelDeploymentBlockerFromText(text: string | null | undefined): string | null {
  if (isVercelFairUseBlocked(text)) {
    return VERCEL_FAIR_USE_BLOCKER;
  }
  if (isVercelDeploymentDisabled(text)) {
    return VERCEL_DEPLOYMENT_DISABLED_BLOCKER;
  }
  return null;
}

export function deploymentDisabledActionItem(): string {
  return "Restore the Vercel project or account live state before rerunning production deployment checks.";
}

export function vercelDeploymentBlockerActionItem(blocker: string): string {
  if (blocker === VERCEL_FAIR_USE_BLOCKER) {
    return "Resolve the Vercel team fair-use block before rerunning production deployment checks.";
  }
  return deploymentDisabledActionItem();
}
