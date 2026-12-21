/** @jest-environment jsdom */
import React from 'react';
import { Form } from 'antd';
import type { FormInstance } from 'antd';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { getFieldCapabilities, type ESFieldCapabilities } from '@/pages/explorer/Elasticsearch/services';
import Values from './index';

jest.mock('@/utils/constant', () => ({ alphabet: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('') }));
jest.mock('@/pages/explorer/Elasticsearch/services', () => ({ getFieldCapabilities: jest.fn() }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const caps: ESFieldCapabilities = {
  'user.keyword': { keyword: { type: 'keyword', aggregatable: true } },
  price: { double: { type: 'double', aggregatable: true } },
};

function renderValues() {
  let form: FormInstance;
  function Host({ index }: { index: string }) {
    const [instance] = Form.useForm();
    form = instance;
    return (
      <Form form={instance}>
        <Form.List name='targets' initialValue={[{}]}>
          {(targets) =>
            targets.map((target) => <Values key={target.key} prefixField={target} prefixFields={['targets']} prefixNameField={[target.name]} datasourceValue={1} index={index} />)
          }
        </Form.List>
      </Form>
    );
  }
  const { rerender } = render(<Host index='logs-*' />);
  return {
    getRow: (row = 0) => form.getFieldValue(['targets', 0, 'query', 'values', row]),
    changeIndex: (index: string) => rerender(<Host index={index} />),
  };
}

async function selectFunction(func: string) {
  fireEvent.mouseDown(screen.getAllByRole('combobox')[0]);
  await act(async () => {
    fireEvent.click(screen.getByTitle(func));
  });
}

async function enterDistinctField(field: string) {
  await selectFunction('distinct_count');
  await act(async () => {
    fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: field } });
  });
}

async function startFieldRequest() {
  await act(async () => {
    jest.advanceTimersByTime(500);
  });
}

describe('Elasticsearch metric field selection', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(getFieldCapabilities).mockReset().mockResolvedValue(caps);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it.each<[string, string | undefined]>([
    ['user.keyword', undefined],
    ['price', 'price'],
    ['$field', '$field'],
  ])('switches to avg with %s selected', async (field, expected) => {
    const editor = renderValues();
    await startFieldRequest();
    expect(getFieldCapabilities).toHaveBeenCalledWith(1, 'logs-*');
    await enterDistinctField(field);
    await selectFunction('avg');
    expect(editor.getRow()).toMatchObject({ func: 'avg', field: expected });
    expect(screen.getAllByRole('combobox')[1]).toHaveValue(expected ?? '');
  });

  it('rechecks a function switched before the metadata arrives', async () => {
    const editor = renderValues();
    await enterDistinctField('user.keyword');
    await selectFunction('avg');
    await startFieldRequest();
    expect(editor.getRow()).toMatchObject({ func: 'avg', field: undefined });
  });

  it('keeps a replacement field entered before the metadata arrives', async () => {
    const editor = renderValues();
    await enterDistinctField('user.keyword');
    await selectFunction('avg');
    await act(async () => {
      fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: 'price' } });
    });
    await startFieldRequest();
    expect(editor.getRow()).toMatchObject({ func: 'avg', field: 'price' });
  });

  it('ignores a previous index response when the current index allows the selected field', async () => {
    let finishOldRequest: (value: ESFieldCapabilities) => void;
    jest.mocked(getFieldCapabilities).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishOldRequest = resolve;
        }),
    );
    const editor = renderValues();
    await startFieldRequest();
    editor.changeIndex('numeric-*');
    await enterDistinctField('user.keyword');
    await selectFunction('avg');
    jest.mocked(getFieldCapabilities).mockResolvedValueOnce({ 'user.keyword': caps.price });
    await startFieldRequest();
    await act(async () => {
      finishOldRequest(caps);
    });
    expect(editor.getRow()).toMatchObject({ func: 'avg', field: 'user.keyword' });
  });
});
