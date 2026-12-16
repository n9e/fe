/** @jest-environment jsdom */
import React from 'react';
import { render } from '@testing-library/react';
import Tags from './Tags';

jest.mock('@/utils', () => ({ copy2ClipBoard: jest.fn() }));

afterEach(() => {
  jest.restoreAllMocks();
});

it('recalculates the overflow count when only maxWidth changes', () => {
  const data = Array.from({ length: 10 }, (_, i) => `service-${i}`);
  // jsdom 没有真实布局，模拟容器、普通标签和 +N 标签的测量宽度。
  jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const width = this.style.maxWidth ? parseFloat(this.style.maxWidth) : this.textContent?.startsWith('+') ? 24 : 110;
    return { width } as DOMRect;
  });

  const { rerender, queryByText } = render(<Tags data={data} maxWidth={360} />);
  expect(queryByText('+4')).not.toBeNull();
  rerender(<Tags data={data} maxWidth={500} />);
  expect(queryByText('+2')).not.toBeNull();
  rerender(<Tags data={data} maxWidth={215} />);
  expect(queryByText('+8')).not.toBeNull();
  rerender(<Tags data={data} maxWidth={360} />);
  expect(queryByText('+4')).not.toBeNull();
});
