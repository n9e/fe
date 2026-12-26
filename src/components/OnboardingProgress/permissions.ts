import _ from 'lodash';

import type { OnboardingDisplayKey } from './useOnboardingProgress';

/**
 * Permission each onboarding step needs, aligned with the backend rt.perm checks
 * (center/router/router.go). 'admin' means the backend route is rt.admin() only.
 *
 * - machine / collectVerified: deploying and configuring Categraf is host management; read-only
 *   accounts can't act on it, so it is tied to /targets/put
 * - hostDashboard / hostAlert: the host pack imports boards (/dashboards/add) and rules (/alert-rules/add);
 *   without the pack action the step falls back to the page that needs the same permission
 * - testDelivered: POST /notify-rule/test is guarded by the /notification-rules view permission
 * - datasource: POST /datasource/upsert is rt.admin()
 */
export const ONBOARDING_STEP_PERMS: Record<OnboardingDisplayKey, string[] | 'admin'> = {
  machine: ['/targets/put'],
  collectVerified: ['/targets/put'],
  hostDashboard: ['/dashboards/add'],
  hostAlert: ['/alert-rules/add'],
  notification: ['/notification-rules/add'],
  testDelivered: ['/notification-rules'],
  datasource: 'admin',
  dashboard: ['/dashboards/add'],
  alert: ['/alert-rules/add'],
  llm: ['/ai-config/llm-configs'],
};

export function isOnboardingStepPermitted(key: OnboardingDisplayKey, perms: string[] | undefined, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  // Perms not loaded yet: keep the step, as before this filter existed
  if (!perms) return true;
  const required = ONBOARDING_STEP_PERMS[key];
  if (required === 'admin') return false;
  return _.every(required, (perm) => _.includes(perms, perm));
}

/**
 * Steps that can only complete after another one: useOnboardingProgress gates their done state on
 * the prerequisite (no host reporting → no host dashboard/alert/collection; no notification rule →
 * no test alert), so offering them while the prerequisite is out of reach is a dead end too.
 */
export const ONBOARDING_STEP_PREREQUISITES: Partial<Record<OnboardingDisplayKey, OnboardingDisplayKey>> = {
  collectVerified: 'machine',
  hostDashboard: 'machine',
  hostAlert: 'machine',
  testDelivered: 'notification',
};

/**
 * A step is shown when it is already done, or the user can do it and its prerequisite is done or
 * doable. Hiding the rest keeps read-only accounts (e.g. a public demo) away from 403 dead ends.
 */
export function getOnboardingVisibleMap(doneMap: Record<OnboardingDisplayKey, boolean>, perms: string[] | undefined, isAdmin: boolean): Record<OnboardingDisplayKey, boolean> {
  const reachable = (key: OnboardingDisplayKey) => doneMap[key] || isOnboardingStepPermitted(key, perms, isAdmin);
  return _.mapValues(ONBOARDING_STEP_PERMS, (_perm, key) => {
    const stepKey = key as OnboardingDisplayKey;
    if (doneMap[stepKey]) return true;
    const prerequisite = ONBOARDING_STEP_PREREQUISITES[stepKey];
    return isOnboardingStepPermitted(stepKey, perms, isAdmin) && (!prerequisite || reachable(prerequisite));
  }) as Record<OnboardingDisplayKey, boolean>;
}
