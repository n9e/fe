/** @jest-environment jsdom */
import React from 'react';
import { Form } from 'antd';
import type { FormInstance } from 'antd';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import TransformationsEditorNG from '..';
import { DashboardRuntimeProvider } from '@/pages/dashboard/globalState';
import type { DashboardSeries } from '@/pages/dashboard/Renderer/datasource/types';
import type { ITransformation } from '@/pages/dashboard/types';
import { dashboardTestRuntimeStore } from '@/test/dashboardRuntime';

const { setGlobalState } = dashboardTestRuntimeStore;

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'zh_CN' } }),
}));

jest.mock('@/App', () => {
  const ReactActual = require('react');
  return { CommonStateContext: ReactActual.createContext({}) };
});

// @/utils/constant 顶层使用 import.meta.env，jest CJS 环境无法解析，按仓库既有约定 mock
jest.mock('@/utils/constant', () => ({
  SIZE: 8,
  alphabet: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
}));

// array-move 为 ESM 包，ts-jest 无法直接转换，按仓库既有约定 mock
jest.mock('array-move', () => ({
  arrayMoveImmutable: (array: unknown[], fromIndex: number, toIndex: number) => {
    const next = [...array];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    return next;
  },
}));

// DocumentDrawer 依赖 @uiw/react-md-editor（ESM），jest 下 mock 掉
jest.mock('@/components/DocumentDrawer', () => ({
  __esModule: true,
  default: () => null,
}));

const logSeries: DashboardSeries[] = [
  { id: 'B-log-1', refId: 'B', metric: { host: 'web-01', message: 'request completed', status: '200' }, data: [], mode: 'raw' },
  { id: 'B-log-2', refId: 'B', metric: { host: 'web-02', message: 'request failed', status: '500' }, data: [], mode: 'raw' },
];

function renderTransformations(steps: ITransformation[], onFormReady: (form: FormInstance) => void) {
  function Harness() {
    const [form] = Form.useForm();
    React.useEffect(() => {
      onFormReady(form);
    }, [form]);
    return (
      <DashboardRuntimeProvider store={dashboardTestRuntimeStore}>
        <Form form={form} initialValues={{ transformationsNG: steps }}>
          <TransformationsEditorNG />
        </Form>
      </DashboardRuntimeProvider>
    );
  }
  return render(<Harness />);
}

function renderOrganize(options: Record<string, unknown>, onFormReady: (form: FormInstance) => void, filterNames?: string[]) {
  const steps: ITransformation[] = filterNames
    ? [
        { id: 'filterFieldsByName', options: { include: { names: filterNames } } },
        { id: 'organize', options: options as ITransformation['options'] },
      ]
    : [{ id: 'organize', options: options as ITransformation['options'] }];
  return renderTransformations(steps, onFormReady);
}

describe('dashboard Organize 编辑器字段列表维护', () => {
  beforeEach(() => {
    setGlobalState('series', logSeries);
  });

  it('options.fields 为空时初始化为当前数据列', async () => {
    let form: FormInstance | undefined;
    renderOrganize({}, (f) => {
      form = f;
    });

    await waitFor(() => {
      expect(form?.getFieldValue(['transformationsNG', 0, 'options', 'fields'])).toEqual(['host', 'message', 'status']);
    });
  });

  it('不覆盖用户已保存的字段顺序（仅追加新列）', async () => {
    let form: FormInstance | undefined;
    const savedOrder = ['status', 'host', 'message'];
    renderOrganize({ fields: savedOrder, indexByName: { status: 0, host: 1, message: 2 } }, (f) => {
      form = f;
    });

    // 组件挂载后不应把 fields 重置为数据列顺序
    await waitFor(() => {
      expect(form?.getFieldValue(['transformationsNG', 0, 'options', 'fields'])).toEqual(['status', 'host', 'message']);
    });
  });

  it('数据源新增字段时追加到已保存字段之后', async () => {
    let form: FormInstance | undefined;
    renderOrganize({ fields: ['host', 'message'] }, (f) => {
      form = f;
    });

    await waitFor(() => {
      expect(form?.getFieldValue(['transformationsNG', 0, 'options', 'fields'])).toEqual(['host', 'message', 'status']);
    });
  });

  it('等待查询时保留已有配置，收到数据后从整理列表移除之前残留的字段', async () => {
    setGlobalState('series', []);
    let form: FormInstance | undefined;
    const names = ['host', 'status', 'optional_field'];
    renderOrganize(
      { fields: ['host', 'message', 'status'] },
      (f) => {
        form = f;
      },
      names,
    );
    const getOptions = (index: number) => form?.getFieldValue(['transformationsNG', index, 'options']);
    expect(getOptions(1).fields).toEqual(['host', 'message', 'status']);
    await act(async () => {
      setGlobalState(
        'series',
        logSeries.map((item) => ({ ...item, metric: { ...item.metric, scrape_region: 'east' } })),
      );
    });
    expect(getOptions(0)).toEqual({ include: { names } });
    expect(getOptions(1).fields).toEqual(['host', 'status']);

    fireEvent.click(screen.getByRole('radio', { name: 'transformations.filterFieldsByName.exclude' }));
    await waitFor(() => expect(getOptions(0)).toEqual({ exclude: { names } }));
    await waitFor(() => expect(getOptions(1).fields).toEqual(['message', 'scrape_region']));
    fireEvent.click(screen.getByRole('radio', { name: 'transformations.filterFieldsByName.include' }));
    await waitFor(() => expect(getOptions(0)).toEqual({ include: { names } }));
    await waitFor(() => expect(getOptions(1).fields).toEqual(['host', 'status']));
  });

  it('编辑已有面板时随前置筛选移除字段，切回后恢复原顺序和中文列名', async () => {
    setGlobalState('series', [{ id: 'A-1', refId: 'A', mode: 'timeSeries', metric: { entName: 'PSU 1', entIndex: '11', scrape_region: 'east' }, data: [[1710000000, 1]] }]);
    const fields = ['entIndex', 'entName', '__value_#A'];
    const renameByName = { entIndex: '部件编号', entName: '名称', '__value_#A': '电源状态' };
    let form: FormInstance | undefined;
    renderOrganize(
      { fields, renameByName },
      (f) => {
        form = f;
      },
      fields,
    );
    const getOptions = () => form?.getFieldValue(['transformationsNG', 1, 'options']);
    const getRenames = () => screen.queryAllByRole<HTMLInputElement>('textbox').map((input) => input.value);

    await waitFor(() => expect(getOptions().fields).toEqual(fields));
    expect(getRenames()).toEqual(['部件编号', '名称', '电源状态']);
    fireEvent.click(screen.getByRole('radio', { name: 'transformations.filterFieldsByName.exclude' }));
    await waitFor(() => expect(getOptions().fields).toEqual(['__time', 'scrape_region']));
    expect(getRenames()).toEqual(['', '']);
    fireEvent.click(screen.getByRole('radio', { name: 'transformations.filterFieldsByName.include' }));
    await waitFor(() => expect(getOptions().fields).toEqual(fields));
    expect(getRenames()).toEqual(['部件编号', '名称', '电源状态']);
  });

  it('有查询结果但排除了全部列时清空整理列表，切回后仍可整理', async () => {
    const fields = ['host', 'message', 'status'];
    let form: FormInstance | undefined;
    renderOrganize(
      { fields },
      (f) => {
        form = f;
      },
      fields,
    );
    const getFields = () => form?.getFieldValue(['transformationsNG', 1, 'options', 'fields']);

    fireEvent.click(screen.getByRole('radio', { name: 'transformations.filterFieldsByName.exclude' }));
    await waitFor(() => expect(getFields()).toEqual([]));
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    fireEvent.click(screen.getByRole('radio', { name: 'transformations.filterFieldsByName.include' }));
    await waitFor(() => expect(getFields()).toEqual(fields));
  });

  it('多帧数据（columns 为空）时不清空已保存的 fields', async () => {
    // 多帧场景下 useColumns 返回 error、columns 为 undefined
    setGlobalState('series', [
      { id: 'A-1', refId: 'A', metric: { a: '1' }, data: [[1710000000, 1]], mode: 'timeSeries', isExp: false },
      { id: 'B-1', refId: 'B', metric: { b: '2' }, data: [[1710000000, 2]], mode: 'timeSeries', isExp: false },
    ]);
    let form: FormInstance | undefined;
    const savedFields = ['a', 'b'];
    renderOrganize({ fields: savedFields }, (f) => {
      form = f;
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(form?.getFieldValue(['transformationsNG', 0, 'options', 'fields'])).toEqual(['a', 'b']);
  });

  it('前置 FilterFieldsByName 未选字段时视同无筛选，保留已保存但暂未出现的字段', async () => {
    let form: FormInstance | undefined;
    renderTransformations(
      [
        { id: 'filterFieldsByName', options: { include: { names: [] } } },
        { id: 'organize', options: { fields: ['host', 'missing_field'] } },
      ],
      (f) => {
        form = f;
      },
    );

    await waitFor(() => {
      expect(form?.getFieldValue(['transformationsNG', 1, 'options', 'fields'])).toEqual(['host', 'missing_field', 'message', 'status']);
    });
  });

  it('FilterFieldsByName 支持禁用切换、删除前置步骤保留 disabled 状态以及自身删除', async () => {
    let form: FormInstance | undefined;
    const { container } = renderTransformations(
      [
        { id: 'merge', options: {} },
        { id: 'filterFieldsByName', options: { include: { names: ['host', 'status'] } } },
        { id: 'organize', options: { fields: ['host', 'status'] } },
      ],
      (f) => {
        form = f;
      },
    );

    await waitFor(() => {
      expect(form?.getFieldValue(['transformationsNG', 2, 'options', 'fields'])).toEqual(['host', 'status']);
    });

    // 禁用 FilterFieldsByName 后，下游 Organize 恢复全部列
    const filterEyeIcon = container.querySelectorAll('.anticon-eye')[1];
    fireEvent.click(filterEyeIcon.closest('button')!);
    await waitFor(() => {
      expect(form?.getFieldValue(['transformationsNG', 1, 'disabled'])).toBe(true);
      expect(form?.getFieldValue(['transformationsNG', 2, 'options', 'fields'])).toEqual(['host', 'status', 'message']);
    });

    // 删除前置 Merge 后，前移到索引 0 的 FilterFieldsByName 仍保留 disabled: true
    const mergeDeleteIcon = container.querySelector('.anticon-delete');
    fireEvent.click(mergeDeleteIcon!.closest('button')!);
    await waitFor(() => {
      expect(form?.getFieldValue(['transformationsNG', 0, 'id'])).toBe('filterFieldsByName');
      expect(form?.getFieldValue(['transformationsNG', 0, 'disabled'])).toBe(true);
    });

    // 删除 FilterFieldsByName 自身
    fireEvent.click(screen.getByRole('button', { name: 'common:btn.delete' }));
    await waitFor(() => {
      const steps = form?.getFieldValue('transformationsNG') as ITransformation[];
      expect(steps.map((step) => step.id)).toEqual(['organize']);
    });
  });

  it('FilterFieldsByName 支持通过清空按钮重置已选字段', async () => {
    let form: FormInstance | undefined;
    const { container } = renderTransformations([{ id: 'filterFieldsByName', options: { include: { names: ['host', 'status'] } } }], (f) => {
      form = f;
    });

    const clearBtn = container.querySelector('.ant-select-clear');
    expect(clearBtn).not.toBeNull();
    fireEvent.mouseDown(clearBtn!);
    fireEvent.click(clearBtn!);

    await waitFor(() => {
      expect(form?.getFieldValue(['transformationsNG', 0, 'options'])).toEqual({ include: { names: [] } });
    });
  });
});
