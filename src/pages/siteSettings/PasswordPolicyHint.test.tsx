/** @jest-environment jsdom */

import React from 'react';
import { render, screen } from '@testing-library/react';
import PasswordPolicyHint from './PasswordPolicyHint';
import { getPasswordPolicy, refreshPasswordPolicyHints } from './passwordPolicy';

jest.mock('@/utils/request', () => jest.fn());
jest.mock('./passwordPolicy', () => ({
  ...jest.requireActual('./passwordPolicy'),
  getPasswordPolicy: jest.fn(),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: { min?: number; max?: number }) => (key === 'passwordPolicy.lengthHint' ? `${values?.min}–${values?.max}` : key),
  }),
}));

test('an already open form refreshes its requirements after a rejected submission', async () => {
  const load = jest.mocked(getPasswordPolicy);
  load
    .mockResolvedValueOnce({ min_length: 8, max_length: 20, min_types: 2, required_types: [] })
    .mockResolvedValueOnce({ min_length: 12, max_length: 32, min_types: 3, required_types: ['digit'] });
  render(<PasswordPolicyHint />);
  expect(await screen.findByText('8–20')).toBeInTheDocument();
  refreshPasswordPolicyHints();
  expect(await screen.findByText('12–32')).toBeInTheDocument();
  expect(screen.queryByText('8–20')).not.toBeInTheDocument();
  expect(load).toHaveBeenLastCalledWith(true);
});
