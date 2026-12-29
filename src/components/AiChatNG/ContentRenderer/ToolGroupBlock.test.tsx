/** @jest-environment jsdom */
import React from 'react';
import { render, screen } from '@testing-library/react';

import ToolGroupBlock from './ToolGroupBlock';
import { IAiChatToolCallGroup } from '../types';

it('shows each kind of step once, with how often it ran', () => {
  const group = { items: ['Search metric names', 'Query metric series', 'Search metric names'].map((content) => ({ content })) } as IAiChatToolCallGroup;
  render(<ToolGroupBlock group={group} isFinish />);
  expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Search metric names×2', 'Query metric series']);
});
