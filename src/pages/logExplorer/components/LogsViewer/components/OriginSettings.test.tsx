/** @jest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DEFAULT_OPTIONS } from '../../../constants';
import useFieldTopNumber, { isValidTopNumber, useLogOptionsWithTopNumber } from '../../../utils/useFieldTopNumber';
import OriginSettings from './OriginSettings';

jest.mock('@/components/TableColumnSelect', () => () => null);
jest.mock('@/utils/constant', () => ({ DatasourceCateEnum: { doris: 'doris' } }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

function Harness() {
  const [options, setOptions] = useLogOptionsWithTopNumber('logs', () => DEFAULT_OPTIONS);
  const [otherTab] = useLogOptionsWithTopNumber('logs', () => DEFAULT_OPTIONS);
  const updateOptions = (patch) => {
    const next = { ...options, ...patch };
    setOptions(next);
    localStorage.setItem('logs@options', JSON.stringify(next));
  };
  return (
    <>
      <OriginSettings showMoreSettings showTopNSettings options={options} updateOptions={updateOptions} fields={[]} />
      <output>{[useFieldTopNumber('logs'), otherTab.topNumber, useFieldTopNumber('other')].join('/')}</output>
    </>
  );
}

async function openSettings() {
  fireEvent.click(screen.getByLabelText('setting'));
  fireEvent.click(await screen.findByText('logs.settings.topNSettings.title', { selector: 'a' }));
  const dialog = within(await screen.findByRole('dialog'));
  return { input: dialog.getByRole('spinbutton'), cancel: dialog.getByRole('button', { name: 'Cancel' }), ok: dialog.getByRole('button', { name: 'OK' }) };
}
afterEach(() => localStorage.clear());

it('discards a cancelled draft and shares confirmed positive integers only within a datasource type', async () => {
  const view = render(<Harness />);
  expect(screen.getByText('5/5/5')).toBeInTheDocument();
  const first = await openSettings();
  fireEvent.change(first.input, { target: { value: '12' } });
  fireEvent.click(first.cancel);
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(localStorage.getItem('logs@options')).toBeNull();
  const second = await openSettings();
  expect(second.input).toHaveValue('5');
  fireEvent.change(second.input, { target: { value: '' } });
  expect(second.ok).toBeDisabled();
  fireEvent.change(second.input, { target: { value: '12' } });
  fireEvent.click(second.ok);
  expect(await screen.findByText('12/12/5')).toBeInTheDocument();
  view.unmount();
  render(<Harness />);
  expect(screen.getByText('12/12/5')).toBeInTheDocument();
});

it('shows the range and allows up to 100 values', async () => {
  render(<Harness />);
  const { input, ok } = await openSettings();
  expect(screen.getByText('logs.settings.topNSettings.extra')).toBeInTheDocument();
  expect(input).toHaveAttribute('aria-valuemin', '1');
  expect(input).toHaveAttribute('aria-valuemax', '100');
  expect(isValidTopNumber(101)).toBe(false);
  fireEvent.change(input, { target: { value: '100' } });
  fireEvent.click(ok);
  expect(await screen.findByText('100/100/5')).toBeInTheDocument();
});

it.each([
  [1, 1],
  [100, 100],
  [101, 100],
  [10000, 100],
  [0, 5],
  [-1, 5],
  [2.5, 5],
  [100.5, 5],
  ['12', 5],
  ['5 OR 1=1', 5],
  [null, 5],
])('validates the stored N before building a query (%p)', (value, expected) => {
  localStorage.setItem('logs@options', JSON.stringify({ topNumber: value }));
  render(<Harness />);
  expect(screen.getByText(`${expected}/${expected}/5`)).toBeInTheDocument();
});
