/** @jest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { VirtuosoMockContext } from 'react-virtuoso';

import { getPromData } from '../services';
import MetricsExplorer from './MetricsExplorer';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../services', () => ({ getPromData: jest.fn() }));

it('renders a window of metrics, resets scrolling on search and inserts only the selected name', async () => {
  const metrics = Array.from({ length: 50000 }, (_, index) => `metric_${index}`);
  const longMetric = `metric_49999_${'long_subsystem_'.repeat(10)}bucket`;
  metrics[49999] = longMetric;
  (getPromData as jest.Mock).mockResolvedValue(metrics);
  const insertAtCursor = jest.fn();
  const updateShow = jest.fn();
  const props = { url: '/proxy', datasourceValue: 1, insertAtCursor, updateShow };
  const { container, rerender } = render(<MetricsExplorer {...props} show={false} />, {
    wrapper: ({ children }) => <VirtuosoMockContext.Provider value={{ viewportHeight: 320, itemHeight: 32 }}>{children}</VirtuosoMockContext.Provider>,
  });
  expect(getPromData).not.toHaveBeenCalled();
  rerender(<MetricsExplorer {...props} show />);
  await screen.findByText('metric_0');
  expect(screen.getAllByText(/^metric_/).length).toBeLessThan(50);
  const list = container.querySelector('.prom-graph-metrics-explorer-list')!;
  fireEvent.click(list);
  expect(insertAtCursor).not.toHaveBeenCalled();
  fireEvent.scroll(list, { target: { scrollTop: 32000 } });
  await screen.findByText('metric_1000');
  // 视口上下各预留至少一屏，快速反向滚动时也能立即显示。
  expect(screen.getByText('metric_990')).toBeTruthy();
  expect(screen.getByText('metric_1019')).toBeTruthy();
  fireEvent.scroll(list, { target: { scrollTop: 16000 } });
  await screen.findByText('metric_500');
  const input = screen.getByPlaceholderText('metricSearchPlaceholder');
  fireEvent.change(input, { target: { value: 'not_found' } });
  expect(screen.getByText('metric_500')).toBeTruthy();
  fireEvent.blur(input);
  expect(screen.getByRole('status').textContent).toBe('metricsNoMatch');
  fireEvent.change(input, { target: { value: '43210' } });
  expect(screen.getByRole('status').textContent).toBe('metricsNoMatch');
  fireEvent.blur(input);
  await screen.findByText('metric_43210');
  expect(screen.queryByText('metric_500')).toBeNull();
  fireEvent.change(input, { target: { value: '' } });
  fireEvent.blur(input);
  await screen.findByText('metric_0');
  fireEvent.change(input, { target: { value: '49999' } });
  fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 });
  const row = await screen.findByText(longMetric);
  expect(row.title).toBe(longMetric);
  fireEvent.click(row);
  expect(insertAtCursor).toHaveBeenCalledWith(longMetric);
  expect(updateShow).toHaveBeenCalledWith(false);
  rerender(<MetricsExplorer {...props} show={false} />);
  await waitFor(() => expect(container.querySelector('input')).toBeNull());
  rerender(<MetricsExplorer {...props} show />);
  await screen.findByText('metric_0');
});

it('distinguishes a failed request from a successful retry with no metrics', async () => {
  const request = getPromData as jest.Mock;
  request.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce([]);
  render(<MetricsExplorer url='/proxy' datasourceValue={1} show insertAtCursor={jest.fn()} updateShow={jest.fn()} />);
  await screen.findByRole('alert');
  expect(screen.getByText('metricsLoadFailed')).toBeTruthy();
  expect(screen.queryByText('metricsEmpty')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'metricsRetry' }));
  await screen.findByText('metricsEmpty');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(request).toHaveBeenCalledTimes(2);
  expect(request).toHaveBeenLastCalledWith('/proxy/1/api/v1/label/__name__/values', {});
});
