/** @jest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryHistory } from 'history';
import { Router } from 'react-router-dom';

import { CommonStateContext, type ICommonState } from '@/App';
import RecordingRulesEmptyGuide, { RECORDING_RULES_DOC_URL } from './EmptyGuide';

jest.mock('@/App', () => ({ CommonStateContext: require('react').createContext({}) }));
jest.mock('@/utils/constant', () => ({ IS_ENT: false }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/components/pageLayout', () => ({ HelpLink: ({ src }: { src: string }) => <a href={src}>Help</a> }));

function renderGuide(gids: string, id: number, isLeaf: boolean) {
  const history = createMemoryHistory();
  render(
    <CommonStateContext.Provider value={{ businessGroup: { id, isLeaf } } as ICommonState}>
      <Router history={history}>
        <RecordingRulesEmptyGuide gids={gids} />
      </Router>
    </CommonStateContext.Provider>,
  );
  return history;
}

it.each<[string, number]>([
  ['-2', -2],
  ['7,8', 7],
  ['7', 7],
])('keeps the help link and hides Add for non-leaf selection %s', (gids, id) => {
  renderGuide(gids, id, false);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.getByRole('link')).toHaveAttribute('href', RECORDING_RULES_DOC_URL);
});

it('opens the selected leaf business group when adding a rule', () => {
  const history = renderGuide('7', 7, true);
  fireEvent.click(screen.getByRole('button', { name: 'common:btn.add' }));
  expect(history.location.pathname).toBe('/recording-rules/add/7');
});
