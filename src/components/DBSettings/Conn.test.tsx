/** @jest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { DatasourceForm } from '@/pages/datasource/components/FormLayout';
import MySQLConn from '@/plugins/mysql/Datasource/components/Conn';
import Conn from './Conn';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/plugins/mysql/Datasource/utils', () => ({ shardRSAEncrypt: jest.fn() }));

it.each(['mysql', 'pgsql'])('keeps %s advanced settings at form level and bound to the correct connection after removal', async (type) => {
  const Connection = type === 'mysql' ? MySQLConn : Conn;
  const onFinish = jest.fn();
  const shards = ['primary', 'replica'].map((addr, index) => ({
    [`${type}.addr`]: addr,
    [`${type}.user`]: 'reader',
    [`${type}.password`]: 'saved-password',
    [`${type}.max_query_rows`]: 100 + index,
  }));
  const { container } = render(
    <DatasourceForm initialValues={{ settings: { [`${type}.shards`]: shards } }} onFinish={onFinish}>
      <Connection type={type} />
      <button type='submit'>Save</button>
    </DatasourceForm>,
  );

  const form = container.querySelector('form')!;
  const basic = form.querySelector<HTMLElement>(':scope > section')!;
  const panels = form.querySelectorAll(':scope > details');
  expect(panels).toHaveLength(2);
  expect(basic.nextElementSibling).toBe(panels[0]);
  expect(panels[0].querySelector('summary')).toHaveTextContent('primary');
  expect(panels[1].querySelector('summary')).toHaveTextContent('replica');
  expect(panels[1]).not.toHaveAttribute('open');

  fireEvent.click(within(basic).getAllByRole('button', { name: 'common:btn.delete' })[0]);
  expect(basic.nextElementSibling).toBe(panels[1]);
  expect(form.querySelectorAll(':scope > details')).toHaveLength(1);

  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(onFinish).toHaveBeenCalledWith({ settings: { [`${type}.shards`]: [expect.objectContaining(shards[1])] } }));
});
