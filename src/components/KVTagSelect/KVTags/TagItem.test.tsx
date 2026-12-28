/** @jest-environment jsdom */
import React from 'react';
import { Form } from 'antd';
import { fireEvent, render } from '@testing-library/react';

import { getEventTagValues } from '../services';
import TagItem from './TagItem';

jest.mock('../services', () => ({ getEventTagValues: jest.fn() }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('loads tag values on focus and shares pending and fresh requests only for the same key', async () => {
  const request = getEventTagValues as jest.MockedFunction<typeof getEventTagValues>;
  request.mockImplementation(async (key) => [key + '-option']);
  const tags = [
    { key: 'regionCode', func: '==', value: 'saved' },
    { key: 'regionCode', func: 'in', value: 'a b' },
    { key: 'cloudRegionCode', func: '==' },
    { key: 'regionCode', func: '==' },
    { key: '', func: '==' },
  ];
  const { container, getByText, findByRole } = render(
    <Form initialValues={{ tags }}>
      <Form.List name='tags'>
        {(fields, { remove }) =>
          fields.map((field) => <TagItem key={field.key} field={field} fullName={['tags']} keyName='key' funcName='func' valueName='value' remove={remove} />)
        }
      </Form.List>
    </Form>,
  );
  const input = (index: number) => container.querySelector<HTMLInputElement>(`#tags_${index}_value`)!;
  expect(input(0).value).toBe('saved');
  expect(getByText('a')).toBeTruthy();
  expect(getByText('b')).toBeTruthy();
  fireEvent.focus(input(4));
  expect(request).not.toHaveBeenCalled();
  fireEvent.focus(input(0));
  fireEvent.focus(input(1));
  fireEvent.focus(input(2));
  fireEvent.keyDown(input(2), { key: 'ArrowDown', which: 40, keyCode: 40 });
  await findByRole('option', { name: 'cloudRegionCode-option' });
  fireEvent.focus(input(3));
  fireEvent.keyDown(input(3), { key: 'ArrowDown', which: 40, keyCode: 40 });
  await findByRole('option', { name: 'regionCode-option' });
  expect(request.mock.calls).toEqual([['regionCode'], ['cloudRegionCode']]);
});
