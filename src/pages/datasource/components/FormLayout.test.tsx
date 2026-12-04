/** @jest-environment jsdom */
import React from 'react';
import { Form, Input } from 'antd';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { DatasourceForm, FormSection } from './FormLayout';

function renderAdvancedField(onFinish: jest.Mock, timeout?: string) {
  render(
    <DatasourceForm initialValues={{ timeout }} onFinish={onFinish}>
      <FormSection title='Advanced settings' collapsible>
        <Form.Item name='timeout' label='Timeout' rules={[{ required: true }]}>
          <Input />
        </Form.Item>
      </FormSection>
      <button type='submit'>Save</button>
    </DatasourceForm>,
  );
}

it('submits the configured value while the section is still collapsed', async () => {
  const onFinish = jest.fn();
  renderAdvancedField(onFinish, '30');
  expect(screen.getByText('Advanced settings').closest('details')).not.toHaveAttribute('open');

  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(onFinish).toHaveBeenCalledWith({ timeout: '30' }));
});

it('opens the section and scrolls to the invalid field on submission', async () => {
  const onFinish = jest.fn();
  renderAdvancedField(onFinish);
  const field = screen.getByLabelText('Timeout').closest<HTMLElement>('.ant-form-item')!;
  field.scrollIntoView = jest.fn();

  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(field.scrollIntoView).toHaveBeenCalled());
  expect(field.closest('details')).toHaveAttribute('open');
  expect(onFinish).not.toHaveBeenCalled();
});
