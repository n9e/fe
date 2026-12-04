/** @jest-environment jsdom */
import React from 'react';
import { Form, Input } from 'antd';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { testItem } from '../../../services';
import TestModal from './index';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en_US' } }) }));
jest.mock('@/pages/eventPipeline/pages/Form/TestModal/EventsTable', () => () => null);
jest.mock('@/pages/eventPipeline/pages/Form/TestModal/MockEventPanel', () => () => null);
jest.mock('@/services/manage', () => ({ getUserInfoList: jest.fn(), getTeamInfoList: jest.fn() }));
jest.mock('../../../services', () => ({ testItem: jest.fn() }));

function Editor({ requestType }: { requestType: string }) {
  const [form] = Form.useForm();
  return (
    <Form form={form} initialValues={{ request_type: requestType }}>
      <Form.Item name='request_type' hidden>
        <Input />
      </Form.Item>
      <TestModal form={form} />
    </Form>
  );
}

async function sendTest(requestType: string, result: Awaited<ReturnType<typeof testItem>>) {
  jest.mocked(testItem).mockResolvedValueOnce(result);
  render(<Editor requestType={requestType} />);
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /test\.btn$/ }));
  });
  const sendButton = await screen.findByRole('button', { name: 'test.run' });
  await act(async () => {
    fireEvent.click(sendButton);
  });
}

it('uses an informational state while Flashduty delivery is unconfirmed', async () => {
  await sendTest('flashduty', { success: true, error_message: '' });

  const title = await screen.findByText('flashduty_request_config.request_sent');
  expect(title.closest('.ant-result')).toHaveClass('ant-result-info');
  expect(screen.getByText('flashduty_request_config.confirm_delivery')).toBeInTheDocument();
});

it('keeps the error state when the Flashduty test fails to send', async () => {
  await sendTest('flashduty', { success: false, error_message: 'Connection timed out' });

  const title = await screen.findByText('test.result_failed');
  expect(title.closest('.ant-result')).toHaveClass('ant-result-error');
  expect(screen.getByText('Connection timed out')).toBeInTheDocument();
  expect(screen.queryByText('flashduty_request_config.confirm_delivery')).not.toBeInTheDocument();
});

it('preserves the success state for other media types', async () => {
  await sendTest('http', { success: true, error_message: '' });

  const title = await screen.findByText('test.result_success');
  expect(title.closest('.ant-result')).toHaveClass('ant-result-success');
});
