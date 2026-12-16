/** @jest-environment jsdom */

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

import AiButton from './index';
import type { IPanel } from '../../../types';

let mockCanAccess = true;
jest.mock('@/components/AiChat/hooks/useFlashAiAccess', () => ({ useCanAccessFlashAiChat: () => mockCanAccess }));

const mockOpen = jest.fn();

jest.mock('@/components/AiChat/hooks/useFlashAiAccess', () => ({
  useCanAccessFlashAiChat: () => true,
}));

jest.mock('@/utils/constant', () => ({
  IS_ENT: false,
}));

jest.mock('@/components/AiChatNG/FlashAiButton', () => ({
  useAiChatOpenWithPrompt: (prompt?: string, options?: unknown) => () => mockOpen(prompt, options),
}));

jest.mock('@/components/AiChat/images/ai-chat/ai_chat_icon.svg', () => ({
  __esModule: true,
  default: 'ai_chat_icon.svg',
}));

jest.mock('@/pages/dashboard/Variables/utils/replaceTemplateVariables', () => ({
  __esModule: true,
  default: (value: string) => value.replace(/\$host/g, 'web-1'),
}));

const SIZE_EXPECTATIONS = {
  small: { buttonClass: 'ant-btn-sm', circleSize: 24, capsuleIconSize: 12 },
  middle: { buttonClass: 'ant-btn', circleSize: 32, capsuleIconSize: 14 },
  large: { buttonClass: 'ant-btn-lg', circleSize: 40, capsuleIconSize: 16 },
} as const;

function createPanel(custom: IPanel['custom']): IPanel {
  return {
    id: 'ai-1',
    name: '',
    description: '',
    type: 'aiButton',
    layout: { h: 2, w: 4, x: 0, y: 0, i: 'ai-1' },
    targets: [],
    options: {},
    custom,
    overrides: [],
  } satisfies IPanel;
}

function renderButton(custom: IPanel['custom']) {
  return render(<AiButton values={createPanel(custom)} series={[]} />);
}

beforeEach(() => {
  mockCanAccess = true;
  mockOpen.mockClear();
});

test('renders the capsule, icon and antd button styles', () => {
  const capsule = renderButton({ style: 'capsule', text: 'Ask AI' });
  expect(screen.getByRole('button', { name: 'Ask AI' }).className).toContain('rounded-full');
  capsule.unmount();

  const icon = renderButton({ style: 'icon', text: 'Ask AI' });
  const iconButton = screen.getByRole('button', { name: 'Ask AI' });
  const images = iconButton.querySelectorAll('img');
  expect(images).toHaveLength(2);
  expect(images[0]).toHaveAttribute('src', 'ai_chat_icon.svg');
  expect(images[1]).toHaveAttribute('src', '/image/ai-chat/ai.gif');
  expect(images[1].className).toContain('clip-path');
  icon.unmount();

  renderButton({ style: 'antd', text: 'Ask AI', type: 'dashed' });
  const antdButton = screen.getByRole('button', { name: 'Ask AI' });
  expect(antdButton).toHaveClass('ant-btn-dashed');
  expect(antdButton.querySelector('img')).not.toBeInTheDocument();
});

test('opens AI chat with the variable-replaced prompt', () => {
  renderButton({ style: 'capsule', text: 'Ask AI', prompt: 'check $host cpu' });

  fireEvent.click(screen.getByRole('button', { name: 'Ask AI' }));

  expect(mockOpen).toHaveBeenCalledWith('check web-1 cpu', expect.objectContaining({ autoExecute: false, reuseConversation: false }));
});

test('uses the default label when button text is empty', () => {
  renderButton({ style: 'capsule', text: '' });

  expect(screen.getByRole('button', { name: 'Nightingale AI' })).toBeInTheDocument();
});

test.each([undefined, null])('renders before editor custom fields register (%s) and applies the restored config', (custom) => {
  const savedPanel = createPanel({ style: 'antd', text: 'Analyze host', type: 'dashed', size: 'large', prompt: 'check $host cpu', autoExecute: true, reuseConversation: true });
  // The editor's watched form values can omit custom until the lazy options have registered their fields.
  const initialPanel = { ...savedPanel, custom } as unknown as IPanel;
  const { rerender } = render(<AiButton values={initialPanel} series={[]} />);

  expect(screen.getByRole('button', { name: 'Nightingale AI' })).toBeInTheDocument();

  rerender(<AiButton values={savedPanel} series={[]} />);
  const button = screen.getByRole('button', { name: 'Analyze host' });
  expect(button).toHaveClass('ant-btn-dashed', 'ant-btn-lg');
  fireEvent.click(button);
  expect(mockOpen).toHaveBeenCalledWith('check web-1 cpu', expect.objectContaining({ autoExecute: true, reuseConversation: true }));
});

test.each(['small', 'middle', 'large'] as const)('applies %s size to every button style', (size) => {
  const expected = SIZE_EXPECTATIONS[size];
  const icon = renderButton({ style: 'icon', size });
  expect(screen.getByRole('button')).toHaveStyle({ width: `${expected.circleSize}px` });
  icon.unmount();
  const antd = renderButton({ style: 'antd', size });
  expect(screen.getByRole('button')).toHaveClass(expected.buttonClass);
  antd.unmount();
  renderButton({ style: 'capsule', size });
  const capsuleButton = screen.getByRole('button');
  expect(capsuleButton).toHaveClass(expected.buttonClass);
  expect(capsuleButton.querySelector('img')).toHaveStyle({ width: `${expected.capsuleIconSize}px`, height: `${expected.capsuleIconSize}px` });
});

test('passes execution and conversation preferences to the launch handler', () => {
  renderButton({ style: 'capsule', prompt: '$host', autoExecute: true, reuseConversation: true });
  fireEvent.click(screen.getByRole('button'));
  expect(mockOpen).toHaveBeenCalledWith('web-1', expect.objectContaining({ autoExecute: true, reuseConversation: true }));
});

test.each(['capsule', 'icon', 'antd'] as const)('keeps existing %s configuration visible but prevents execution without access', (style) => {
  const panel = createPanel({ style, text: 'Saved action', prompt: 'saved prompt', autoExecute: true });
  const snapshot = JSON.stringify(panel);
  mockCanAccess = false;
  const { rerender } = render(<AiButton values={panel} series={[]} />);
  expect(screen.getByRole('button', { name: 'Saved action' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Saved action' }));
  expect(mockOpen).not.toHaveBeenCalled();
  mockCanAccess = true;
  rerender(<AiButton values={panel} series={[]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Saved action' }));
  expect(mockOpen).toHaveBeenCalledWith('saved prompt', expect.objectContaining({ autoExecute: true }));
  expect(JSON.stringify(panel)).toBe(snapshot);
});
