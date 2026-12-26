import { getOnboardingVisibleMap, isOnboardingStepPermitted, ONBOARDING_STEP_PERMS } from './permissions';
import type { OnboardingDisplayKey } from './useOnboardingProgress';

const ALL_KEYS = Object.keys(ONBOARDING_STEP_PERMS) as OnboardingDisplayKey[];

function doneMapOf(done: OnboardingDisplayKey[]): Record<OnboardingDisplayKey, boolean> {
  return ALL_KEYS.reduce((acc, key) => ({ ...acc, [key]: done.includes(key) }), {} as Record<OnboardingDisplayKey, boolean>);
}

describe('isOnboardingStepPermitted', () => {
  it('lets admins do every step, including admin-only ones', () => {
    ALL_KEYS.forEach((key) => expect(isOnboardingStepPermitted(key, [], true)).toBe(true));
  });

  it('keeps every step while perms are not loaded yet', () => {
    ALL_KEYS.forEach((key) => expect(isOnboardingStepPermitted(key, undefined, false)).toBe(true));
  });

  it('never permits admin-only steps to non-admins, whatever perms they hold', () => {
    expect(isOnboardingStepPermitted('datasource', ['/datasources', '/help/source'], false)).toBe(false);
  });

  it('requires every listed permission', () => {
    expect(isOnboardingStepPermitted('dashboard', ['/dashboards'], false)).toBe(false);
    expect(isOnboardingStepPermitted('dashboard', ['/dashboards', '/dashboards/add'], false)).toBe(true);
  });
});

describe('getOnboardingVisibleMap', () => {
  it('hides pending steps a read-only user cannot do, but keeps the ones already done', () => {
    const readOnlyPerms = ['/targets', '/dashboards', '/alert-rules', '/notification-rules'];
    const visible = getOnboardingVisibleMap(doneMapOf(['machine', 'datasource', 'dashboard', 'alert', 'notification']), readOnlyPerms, false);

    // done steps stay visible even without permission
    expect(visible.machine).toBe(true);
    expect(visible.datasource).toBe(true);
    expect(visible.dashboard).toBe(true);
    // pending dead ends are hidden
    expect(visible.collectVerified).toBe(false);
    expect(visible.llm).toBe(false);
    expect(visible.hostDashboard).toBe(false);
    expect(visible.hostAlert).toBe(false);
    // sending a test alert only needs the notification-rules view permission
    expect(visible.testDelivered).toBe(true);
  });

  it('hides a step whose prerequisite the user can neither see done nor do', () => {
    // Can import dashboards and alert rules, but cannot deploy hosts, and none report yet
    const perms = ['/dashboards/add', '/alert-rules/add', '/notification-rules'];
    const visible = getOnboardingVisibleMap(doneMapOf([]), perms, false);
    expect(visible.hostDashboard).toBe(false);
    expect(visible.hostAlert).toBe(false);
    // Can open the test dialog, but no notification rule exists and none can be created
    expect(visible.testDelivered).toBe(false);
    // The plain data-track steps need no prerequisite
    expect(visible.dashboard).toBe(true);
    expect(visible.alert).toBe(true);
  });

  it('offers a dependent step once its prerequisite is done', () => {
    const perms = ['/dashboards/add', '/notification-rules'];
    const visible = getOnboardingVisibleMap(doneMapOf(['machine', 'notification']), perms, false);
    expect(visible.hostDashboard).toBe(true);
    expect(visible.testDelivered).toBe(true);
  });

  it('shows every step to admins', () => {
    const visible = getOnboardingVisibleMap(doneMapOf([]), [], true);
    ALL_KEYS.forEach((key) => expect(visible[key]).toBe(true));
  });
});
