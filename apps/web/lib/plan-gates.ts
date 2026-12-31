import { isPaidPlan } from '@fresher-ats/shared';

export function hasPlacementComplete(
  plan?: string | null,
  expiresAt?: string | null
): boolean {
  if (!isPaidPlan(plan, expiresAt)) return false;
  return plan === 'placement_complete';
}

export function hasProOrComplete(
  plan?: string | null,
  expiresAt?: string | null
): boolean {
  if (!isPaidPlan(plan, expiresAt)) return false;
  return (
    plan === 'pro_apply' ||
    plan === 'placement_complete' ||
    plan === 'pro' ||
    plan === 'apply_pass' ||
    plan === 'placement_season'
  );
}

export function isActiveStarter(
  plan?: string | null,
  expiresAt?: string | null
): boolean {
  if (!isPaidPlan(plan, expiresAt)) return false;
  return plan === 'starter';
}

export function getRequiredPlanLabel(planId: 'starter' | 'pro_apply' | 'placement_complete'): string {
  if (planId === 'starter') return 'Starter Pack (₹99 / 30 days)';
  if (planId === 'pro_apply') return 'Pro Apply (₹299 / 3 months)';
  return 'Placement Complete (₹599 / 3 months)';
}
