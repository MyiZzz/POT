export const VERCEL_DEPLOYMENT_DISABLED_BLOCKER = "Vercel deployment disabled";

export function isVercelDeploymentDisabled(text: string | null | undefined): boolean {
  return text?.includes("DEPLOYMENT_DISABLED") === true;
}

export function deploymentDisabledActionItem(): string {
  return "Restore the Vercel project or account live state before rerunning production deployment checks.";
}
