/** @jest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ListMoreButton } from './ListActionButtons';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('blocks clicks on the tooltip wrapper while disabled and opens the menu once enabled', async () => {
  const action = (disabled: boolean) => (
    <ListMoreButton disabled={disabled}>
      <ul>
        <li>Batch action</li>
      </ul>
    </ListMoreButton>
  );
  const { rerender } = render(action(true));
  const button = screen.getByRole('button', { name: 'common:btn.more' });
  expect(button).toBeDisabled();
  // AntD 将禁用按钮的指针事件交给 Tooltip 的包裹元素。
  fireEvent.click(button.parentElement!);
  expect(screen.queryByText('Batch action')).not.toBeInTheDocument();
  rerender(action(false));
  fireEvent.click(screen.getByRole('button', { name: 'common:btn.more' }));
  expect(await screen.findByText('Batch action')).toBeInTheDocument();
});
