import _ from 'lodash';
import type { ParsedQuery } from 'query-string';

import getFormValuesBySearchParams from './getFormValuesBySearchParams';
import formValuesIsInItems from './formValuesIsInItems';
import { DEFAULT_ACTIVE_KEY, LOCALE_ACTIVE_KEY } from '../constants';

export function getLocalActiveKey(params: ParsedQuery, items: any[]) {
  const formValues = getFormValuesBySearchParams(params);
  if (formValues) {
    const item = _.find(items, (item) => {
      return formValuesIsInItems(formValues, [item]);
    });
    if (item) {
      return item.key;
    }
  }
  try {
    const activeKey = localStorage.getItem(LOCALE_ACTIVE_KEY);
    if (activeKey && items.some((item) => item.key === activeKey)) return activeKey;
  } catch (error) {
    console.warn(error);
  }
  return items[0]?.key ?? DEFAULT_ACTIVE_KEY;
}

export function setLocalActiveKey(activeKey: string) {
  try {
    localStorage.setItem(LOCALE_ACTIVE_KEY, activeKey);
  } catch (error) {
    console.warn(error);
  }
}
