/** @jest-environment jsdom */
import React from 'react';
import { Form, message } from 'antd';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import KVTagSelect from '../KVTagSelect';
import EditableTagsSelect from './index';

jest.mock('../KVTagSelect/KVTags', () => () => null);
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const tags = ['app=api', 'env=prod', 'team=ops'];

it('edits only the selected KV value and emits one ordered update to the form', async () => {
  const user = userEvent.setup();
  const onChange = jest.fn();
  render(
    <Form initialValues={{ tags }} onValuesChange={onChange}>
      <Form.Item name='tags'>
        <KVTagSelect />
      </Form.Item>
    </Form>,
  );
  await user.dblClick(screen.getByText('env=prod'));
  const editor = screen.getByRole<HTMLInputElement>('textbox');
  expect(editor).toHaveFocus();
  expect(editor.value.slice(editor.selectionStart!, editor.selectionEnd!)).toBe('prod');
  await user.keyboard('预发');
  fireEvent.keyDown(editor, { key: 'Enter', which: 13, isComposing: true });
  fireEvent.keyDown(editor, { key: 'Backspace', which: 8 });
  expect(onChange).not.toHaveBeenCalled();
  await user.keyboard('{Enter}');
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange.mock.calls[0][0]).toEqual({ tags: ['app=api', 'env=预发', 'team=ops'] });
  expect(screen.getByRole('combobox')).toHaveFocus();
});

it('selects the entire plain tag, cancels a draft and saves on blur', async () => {
  const user = userEvent.setup();
  const onChange = jest.fn();
  render(<EditableTagsSelect defaultValue={['one', 'two']} onChange={onChange} open={false} />);
  await user.click(screen.getByRole('combobox'));
  await user.keyboard('{ArrowLeft}{Enter}');
  expect(screen.getByRole('textbox')).toHaveValue('two');
  await user.keyboard('cancel{Escape}');
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByText('two')).toBeInTheDocument();
  await user.dblClick(screen.getByText('two'));
  await user.keyboard('three');
  await user.click(document.body);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(screen.getByText('three')).toBeInTheDocument();
});

it.each([
  ['', 'empty'],
  ['app=api', 'duplicate'],
  ['bad', 'append_tags_msg2'],
  ['env=prod ', 'spaces'],
])('keeps the original for invalid draft "%s" on Enter and blur', (draft, error) => {
  const warn = jest.spyOn(message, 'warning').mockImplementation(jest.fn());
  const onChange = jest.fn();
  render(<KVTagSelect value={tags} onChange={onChange} />);
  fireEvent.doubleClick(screen.getByText('env=prod'));
  const editor = screen.getByRole('textbox');
  fireEvent.change(editor, { target: { value: draft } });
  fireEvent.keyDown(editor, { key: 'Enter' });
  expect(editor).toHaveAttribute('aria-invalid', 'true');
  fireEvent.blur(editor);
  expect(warn).toHaveBeenCalledWith(error);
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByText('env=prod')).toBeInTheDocument();
  warn.mockRestore();
});

it('allows fixing invalid tags and preserves space-separated addition and removal', async () => {
  const user = userEvent.setup();
  render(<KVTagSelect defaultValue={['bad']} />);
  expect(screen.getByText('bad').closest('.ant-tag')).toHaveClass('ant-tag-error');
  await user.dblClick(screen.getByText('bad'));
  await user.keyboard('app=api{Enter}env=dev ');
  expect(screen.getByText('app=api').closest('.ant-tag')).not.toHaveClass('ant-tag-error');
  await user.click(screen.getByText('env=dev').closest('.ant-tag')!.querySelector('.ant-tag-close-icon')!);
  expect(screen.queryByText('env=dev')).toBeNull();
  expect(screen.queryByRole('textbox')).toBeNull();
});

it('keeps identical tags visible and removable, and allows editing the last copy', async () => {
  const user = userEvent.setup();
  const onChange = jest.fn();
  const onDeselect = jest.fn();
  render(<KVTagSelect defaultValue={['env=prod', 'env=dev', 'env=prod']} onChange={onChange} onDeselect={onDeselect} />);
  const copies = screen.getAllByText('env=prod');
  expect(copies).toHaveLength(2);
  for (const copy of copies) {
    await user.dblClick(copy);
    expect(screen.queryByRole('textbox')).toBeNull();
  }
  expect(await screen.findByRole('tooltip')).toHaveTextContent('duplicate_hint');
  expect(onChange).not.toHaveBeenCalled();

  await user.dblClick(screen.getByText('env=dev'));
  await user.keyboard('test{Enter}');
  expect(onChange).toHaveBeenLastCalledWith(['env=prod', 'env=test', 'env=prod']);
  await user.click(screen.getAllByText('env=prod')[0].closest('.ant-tag')!.querySelector('.ant-tag-close-icon')!);
  expect(onDeselect).toHaveBeenCalledWith('env=prod', expect.anything());
  expect(onChange).toHaveBeenLastCalledWith(['env=test', 'env=prod']);
  await user.dblClick(screen.getByText('env=prod'));
  await user.keyboard('staging{Enter}');
  expect(onChange).toHaveBeenLastCalledWith(['env=test', 'env=staging']);
});

it('preserves repeated values on entry, blur and token splitting until explicitly removed', async () => {
  const user = userEvent.setup();
  const onChange = jest.fn();
  const initial = ['env=prod', 'app=api', 'env=prod'];
  render(<KVTagSelect defaultValue={initial} onChange={onChange} allowClear />);
  const search = screen.getByRole('combobox');
  await user.click(search);
  await user.keyboard('env=prod');
  fireEvent.keyDown(search, { key: 'Enter', keyCode: 13 });
  expect(onChange).not.toHaveBeenCalled();
  await user.keyboard('team=ops region=cn');
  fireEvent.keyDown(search, { key: 'Enter', keyCode: 13 });
  await user.keyboard('site=hz');
  await user.click(document.body);
  expect(onChange).toHaveBeenLastCalledWith([...initial, 'team=ops', 'region=cn', 'site=hz']);
  await user.click(document.querySelector('.ant-select-clear')!);
  expect(onChange).toHaveBeenLastCalledWith([]);
});

it('removes only one copy on Backspace and keeps the others visible', () => {
  const onChange = jest.fn();
  render(<KVTagSelect defaultValue={['env=prod', 'env=prod', 'env=prod']} onChange={onChange} />);
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Backspace', keyCode: 8 });
  expect(onChange).toHaveBeenLastCalledWith(['env=prod', 'env=prod']);
  const copies = screen.getAllByText('env=prod');
  expect(copies).toHaveLength(2);
  expect(screen.queryByRole('button', { name: 'env=prod' })).toBeNull();
});

it('offers one dropdown option per repeated tag and removes only one copy on deselect', async () => {
  const user = userEvent.setup();
  const onChange = jest.fn();
  render(<EditableTagsSelect defaultValue={['one', 'two', 'one']} options={[{ label: 'Two', value: 'two' }]} onChange={onChange} />);
  await user.click(screen.getByRole('combobox'));
  const option = screen.getByText('one', { selector: '.ant-select-item-option-content' });
  await user.click(option);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith(['one', 'two']);
  expect(screen.getByRole('button', { name: 'one' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Two' })).toBeInTheDocument();
});

it('checks hidden copies and discards a draft if the edited tag becomes duplicated', () => {
  const onChange = jest.fn();
  const single = <KVTagSelect value={['env=prod']} onChange={onChange} />;
  const { rerender } = render(single);
  fireEvent.doubleClick(screen.getByText('env=prod'));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'env=draft' } });
  rerender(<KVTagSelect value={['env=prod', 'env=prod']} maxTagCount={1} onChange={onChange} />);
  fireEvent.doubleClick(screen.getByText('env=prod'));
  expect(screen.queryByRole('textbox')).toBeNull();
  rerender(single);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(onChange).not.toHaveBeenCalled();
});

it('does not edit disabled, read-only or multiple-mode selections', () => {
  const { rerender } = render(<KVTagSelect value={tags} disabled />);
  function expectReadOnly() {
    fireEvent.doubleClick(screen.getByText('app=api'));
    expect(screen.queryByRole('textbox')).toBeNull();
  }
  expectReadOnly();
  rerender(<KVTagSelect value={tags} mode='multiple' />);
  expectReadOnly();
  rerender(<KVTagSelect value={tags} editable={false} />);
  expectReadOnly();
  rerender(
    <Form disabled>
      <KVTagSelect value={tags} />
    </Form>,
  );
  expectReadOnly();
});

it('keeps editing separate from the searchable dropdown and supports spaces in existing values', async () => {
  const user = userEvent.setup();
  const onChange = jest.fn();
  render(<KVTagSelect open={undefined} defaultValue={['store=New York']} options={[{ label: 'env=dev', value: 'env=dev' }]} onChange={onChange} />);
  const search = screen.getByRole('combobox');
  await user.click(search);
  await user.dblClick(screen.getByRole('button', { name: 'store=New York' }));
  expect(search).toHaveAttribute('aria-expanded', 'false');
  await user.keyboard('San Diego{Enter}');
  expect(onChange).toHaveBeenCalledWith(['store=San Diego']);
  await user.click(search);
  await user.keyboard('env');
  await user.click(screen.getByText('env=dev', { selector: '.ant-select-item-option-content' }));
  expect(onChange).toHaveBeenLastCalledWith(['store=San Diego', 'env=dev']);
});

it('discards the draft if a controlled form replaces its tags', () => {
  const { rerender } = render(<KVTagSelect value={tags} />);
  fireEvent.doubleClick(screen.getByText('env=prod'));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'env=draft' } });
  rerender(<KVTagSelect value={[]} />);
  rerender(<KVTagSelect value={tags} />);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getByText('env=prod')).toBeInTheDocument();
});
