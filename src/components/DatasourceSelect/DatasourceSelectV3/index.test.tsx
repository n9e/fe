/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';

jest.mock('@/App', () => ({
  __esModule: true,
  CommonStateContext: React.createContext({
    datasourceList: [],
    datasourceCateOptions: [],
    isPlus: false,
  }),
}));
jest.mock('react-i18next', () => ({
  __esModule: true,
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'zh_CN' } }),
}));
jest.mock('@/components/AdvancedWrap/utils', () => ({
  __esModule: true,
  allCates: [],
  getCateDisplayLabel: () => undefined,
}));
jest.mock('@/utils/constant', () => ({ IS_ENT: false, IS_PLUS: false }));

import DatasourceSelectV3 from './index';
import EmptyDatasourcePopover from '../EmptyDatasourcePopover';

describe('DatasourceSelectV3', () => {
  it('only shows the empty datasource popover when explicitly enabled', async () => {
    const { rerender } = render(<DatasourceSelectV3 datasourceList={[]} />);

    expect(screen.getByRole('combobox')).toBeEnabled();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    rerender(<DatasourceSelectV3 datasourceList={[]} showEmptyDatasourcePopover />);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('common:datasource.empty_modal.title');
  });

  it('also keeps directly wrapped controls usable without opening the popover', () => {
    render(
      <EmptyDatasourcePopover datasourceList={[]}>
        <button>Query</button>
      </EmptyDatasourcePopover>,
    );

    expect(screen.getByRole('button', { name: 'Query' })).toBeEnabled();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('keeps an injected datasource variable value instead of marking it as deleted', () => {
    render(
      <DatasourceSelectV3
        value='${datasource}'
        datasourceList={[]}
        datasourceCateList={[]}
        ajustDatasourceList={() => [
          {
            id: '${datasource}',
            name: '${datasource}',
            plugin_type: 'prometheus',
          },
        ]}
        showEmptyDatasourcePopover={false}
      />,
    );

    expect(screen.getByText('${datasource}')).toBeInTheDocument();
    expect(screen.queryByText(/deleted/)).not.toBeInTheDocument();
  });
});
