/** @jest-environment jsdom */
import { act, renderHook } from '@testing-library/react';
import useVisibleColumns from './useVisibleColumns';

const config = [
  { name: 'name', visible: true },
  { name: 'id', visible: false },
];
const key = 'test-visible-columns';
beforeEach(() => localStorage.clear());

it('applies temporary columns without creating a local preference', () => {
  const { result } = renderHook(() => useVisibleColumns(config, key));
  act(() => result.current.setViewColumns(['id']));
  expect(result.current.visibleColumns).toEqual(['id']);
  expect(localStorage.getItem(key)).toBeNull();
  act(() => result.current.setViewColumns(undefined));
  expect(result.current.visibleColumns).toEqual(['name']);
  expect(localStorage.getItem(key)).toBeNull();
});

it('restores the latest manual choice after resetting and clearing a view', () => {
  localStorage.setItem(key, JSON.stringify(['id']));
  const { result } = renderHook(() => useVisibleColumns(config, key));
  act(() => result.current.setViewColumns(['name']));
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(['id']);
  act(() => result.current.setVisibleColumns(['name', 'id']));
  act(() => result.current.setViewColumns(['name']));
  expect(result.current.visibleColumns).toEqual(['name']);
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(['name', 'id']);
  act(() => result.current.setViewColumns(undefined));
  expect(result.current.visibleColumns).toEqual(['name', 'id']);
});

it('distinguishes explicitly empty views from legacy or obsolete columns', () => {
  const { result } = renderHook(() => useVisibleColumns(config, key));
  expect(result.current.resolveViewColumns([])).toEqual([]);
  expect(result.current.resolveViewColumns()).toBeUndefined();
  expect(result.current.resolveViewColumns(['obsolete'])).toBeUndefined();
  expect(result.current.resolveViewColumns(['obsolete', 'id'])).toEqual(['id']);
});

it.each([
  { saved: ['obsolete', 'id'], expected: ['id'] },
  { saved: ['obsolete'], expected: ['name'] },
  { saved: [], expected: [] },
  {
    saved: [
      { name: 'id', visible: true },
      { name: 'obsolete', visible: true },
    ],
    expected: ['id'],
  },
])('normalizes cached columns $saved without rewriting storage', ({ saved, expected }) => {
  const raw = JSON.stringify(saved);
  localStorage.setItem(key, raw);
  const { result } = renderHook(() => useVisibleColumns(config, key));
  expect(result.current.localColumns).toEqual(expected);
  expect(result.current.visibleColumns).toEqual(expected);
  expect(result.current.resolveViewColumns(result.current.visibleColumns)).toEqual(expected);
  act(() => result.current.setViewColumns(['id', 'name']));
  act(() => result.current.setViewColumns(undefined));
  expect(result.current.visibleColumns).toEqual(expected);
  expect(localStorage.getItem(key)).toBe(raw);
});
