import _ from 'lodash';

import request from '@/utils/request';
import { RequestMethod } from '@/store/common';

import { Item, FormValues } from './types';

export type { Item, FormValues };

export const getList = function (options?: { silence?: boolean }): Promise<Item[]> {
  return request('/api/n9e/ai-llm-configs', {
    method: RequestMethod.Get,
    silence: options?.silence,
  }).then((res) => res.dat ?? []);
};

export const getItem = function (id: number): Promise<Item> {
  return request(`/api/n9e/ai-llm-config/${id}`, {
    method: RequestMethod.Get,
  }).then((res) => res.dat);
};

export const postItem = function (data: Item) {
  return request('/api/n9e/ai-llm-configs', {
    method: RequestMethod.Post,
    data,
  }).then((res) => res.dat);
};

export const putItem = function (id: number, data: Item) {
  return request(`/api/n9e/ai-llm-config/${id}`, {
    method: RequestMethod.Put,
    data,
  }).then((res) => res.dat);
};

export const deleteItem = function (id: number) {
  return request(`/api/n9e/ai-llm-config/${id}`, {
    method: RequestMethod.Delete,
  }).then((res) => res.dat);
};

export const testConnection = function (data: Item): Promise<{
  duration_ms: number;
  success: boolean;
  error?: string;
}> {
  return request('/api/n9e/ai-llm-config/test', {
    method: RequestMethod.Post,
    data,
  }).then((res) => res.dat);
};
