/** @jest-environment jsdom */
import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

jest.mock('@/utils/constant', () => ({ IS_ENT: true }));
jest.mock('../ModalHOC', () => ({ __esModule: true, default: (Component: React.ComponentType<any>) => Component }));
jest.mock('./Document', () => ({ __esModule: true, default: () => null }));
jest.mock('@uiw/react-md-editor', () => ({ __esModule: true, default: { Markdown: ({ source }: { source: string }) => <div>{source}</div> } }));

import DocumentDrawer from './index';

const Drawer = DocumentDrawer as unknown as React.ComponentType<any>;
const documentPath = '/docs/content/flashcat/firemap/firemap-timeline/';
const props = { visible: true, destroy: jest.fn(), title: '文档', documentPath, type: 'iframe' };
const originalFetch = global.fetch;

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'zh_CN', fallbackLng: false, resources: {}, initImmediate: false });
});

afterEach(() => {
  global.fetch = originalFetch;
  document.body.className = '';
});

it.each([
  ['zh_CN', ''],
  ['zh_HK', '_hk'],
  ['en_US', '_en'],
])('企业版在明暗主题下跟随 %s，正文和更多文档使用相同后缀', async (language, suffix) => {
  await i18n.changeLanguage(language);
  document.body.className = 'theme-light';
  const { rerender } = render(<Drawer {...props} />);
  const path = `${documentPath.slice(0, -1)}${suffix}/`;
  expect(document.querySelector('iframe')).toHaveAttribute('src', `${path}?onlyContent&theme=light`);
  expect(screen.getByRole('link')).toHaveAttribute('href', path);

  document.body.className = 'theme-dark';
  rerender(<Drawer {...props} />);
  expect(document.querySelector('iframe')).toHaveAttribute('src', `${path}?onlyContent&theme=dark`);
});

it('已打开的抽屉响应系统语言变化，并保留显式语言覆盖、私有部署路径和锚点', async () => {
  await i18n.changeLanguage('zh_CN');
  const { rerender } = render(<Drawer {...props} documentPath={`https://flashcat.cloud${documentPath}`} anchor='#usage' />);
  await act(async () => {
    await i18n.changeLanguage('zh_HK');
  });
  expect(document.querySelector('iframe')).toHaveAttribute('src', `${documentPath.slice(0, -1)}_hk/?onlyContent&theme=light#usage`);
  expect(screen.getByRole('link')).toHaveAttribute('href', `${documentPath.slice(0, -1)}_hk/#usage`);

  rerender(<Drawer {...props} language='en_US' />);
  expect(document.querySelector('iframe')).toHaveAttribute('src', `${documentPath.slice(0, -1)}_en/?onlyContent&theme=light`);
});

it('Markdown 随语言重新加载，旧语言的延迟响应不覆盖当前文档', async () => {
  let finishChinese: (response: { status: number; text: () => Promise<string> }) => void = () => {};
  global.fetch = jest.fn().mockImplementation((url: string) => {
    if (url.endsWith('/zh_CN.md'))
      return new Promise((resolve) => {
        finishChinese = resolve;
      });
    return Promise.resolve({ status: 200, text: () => Promise.resolve('English documentation') });
  });
  await i18n.changeLanguage('zh_CN');
  render(<Drawer {...props} type='md' documentPath='/n9e-docs/example' />);
  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith('/n9e-docs/example/zh_CN.md'));
  await act(async () => {
    await i18n.changeLanguage('en_US');
  });
  await screen.findByText('English documentation');
  expect(global.fetch).toHaveBeenCalledWith('/n9e-docs/example/en_US.md');
  await act(async () => {
    finishChinese({ status: 200, text: () => Promise.resolve('旧中文文档') });
  });
  expect(screen.queryByText('旧中文文档')).not.toBeInTheDocument();
  expect(screen.getByText('English documentation')).toBeInTheDocument();
});
