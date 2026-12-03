import request from '@/utils/request';
import { RequestMethod } from '@/store/common';

export const passwordTypes = ['uppercase', 'lowercase', 'digit', 'special'] as const;
export const passwordPolicyRefreshEvent = 'n9e:password-policy-refresh';

export interface PasswordPolicy {
  min_length: number;
  max_length: number;
  min_types: number;
  required_types: (typeof passwordTypes)[number][];
  needs_repair?: boolean;
}

export function getPasswordPolicy(passiveAuth = false) {
  return request('/api/n9e/password-policy', { method: RequestMethod.Get, silence: true, passiveAuth }).then((res) => res.dat as PasswordPolicy);
}

export function refreshPasswordPolicyHints() {
  window.dispatchEvent(new Event(passwordPolicyRefreshEvent));
}
