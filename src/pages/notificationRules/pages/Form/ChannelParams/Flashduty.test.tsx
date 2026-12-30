/** @jest-environment jsdom */
import React from 'react';
import { Button, Form } from 'antd';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import type { ChannelItem } from '@/pages/notificationChannels/types';
import request from '@/utils/request';

import Flashduty from './Flashduty';

jest.mock('@/utils/request', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const mockRequest = jest.mocked(request);
const dedicatedError = 'only shared integration is supported, please use a shared integration_key';
const dedicatedHint = 'notification_configuration.flashduty.dedicated_integration_hint';
const listPath = ['extra_config', 'escalations'];

function Editor({ channelId, ids, onFinish }: { channelId: number; ids?: number[]; onFinish?: (values: unknown) => void }) {
  return (
    <Form initialValues={{ extra_config: { escalations: [{ params: { ids } }] } }} onFinish={onFinish}>
      <Form.List name={listPath}>
        {(fields) => fields.map((field) => <Flashduty key={field.key} prefixNamePath={listPath} field={field} channelItem={{ id: channelId } as ChannelItem} />)}
      </Form.List>
      <Button htmlType='submit'>Save</Button>
    </Form>
  );
}

beforeEach(() => {
  mockRequest.mockReset();
});

it('explains a dedicated integration and lets the rule save without an old space selection', async () => {
  mockRequest.mockRejectedValueOnce(new Error(dedicatedError));
  const save = jest.fn();
  render(<Editor channelId={10} ids={[42]} onFinish={save} />);

  expect(await screen.findByText(dedicatedHint)).toBeVisible();
  expect(screen.getByRole('combobox')).toBeDisabled();
  expect(screen.queryByText(dedicatedError)).not.toBeInTheDocument();
  expect(screen.queryByText('42')).not.toBeInTheDocument();
  expect(mockRequest).toHaveBeenCalledWith('/api/n9e/flashduty-channel-list/10', expect.objectContaining({ silence: true, errorHandler: expect.any(Function) }));

  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(save).toHaveBeenCalledWith({ extra_config: { escalations: [{ params: { ids: [] } }] } }));
});

it('shows other lookup errors on the field and preserves the saved space selection', async () => {
  mockRequest.mockRejectedValueOnce(new Error('integration key invalid'));
  const save = jest.fn();
  render(<Editor channelId={11} ids={[42]} onFinish={save} />);

  expect(await screen.findByText('integration key invalid')).toBeVisible();
  expect(screen.queryByText(dedicatedHint)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(save).toHaveBeenCalledWith({ extra_config: { escalations: [{ params: { ids: [42] } }] } }));
});

it('lets the user select a space for a shared integration', async () => {
  mockRequest.mockResolvedValueOnce({ dat: [{ channel_id: 42, channel_name: 'On-call', status: 'enabled' }] });
  const save = jest.fn();
  render(<Editor channelId={12} onFinish={save} />);

  const select = screen.getByRole('combobox');
  expect(select).toBeEnabled();
  fireEvent.mouseDown(select);
  fireEvent.click(await screen.findByText('On-call'));
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(save).toHaveBeenCalledWith({ extra_config: { escalations: [{ params: { ids: [42] } }] } }));
});
