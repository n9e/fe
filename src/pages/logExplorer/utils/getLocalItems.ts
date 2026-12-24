import _ from 'lodash';
import moment from 'moment';
import type { ParsedQuery } from 'query-string';

import { DatasourceCateEnum } from '@/utils/constant';
import { isMathString, parseRange } from '@/components/TimeRangePicker';

import getFormValuesBySearchParams from './getFormValuesBySearchParams';
import formValuesIsInItems, { isESIndexPattern } from './formValuesIsInItems';
import getUUID from './getUUID';
import { DEFAULT_ACTIVE_KEY, LOCALE_KEY } from '../constants';

export function getLocalItems(params: ParsedQuery, defaultFormValues = {}) {
  let items: any[] = [];
  const formValues = getFormValuesBySearchParams(params);
  const { start, end } = params;
  // 只指定时间时保留原来的行为。可还原的查询只需要更新命中的页签。
  const searchRange =
    !formValues && typeof start === 'string' && start && typeof end === 'string' && end
      ? { start: isMathString(start) ? start : moment(Number(start)), end: isMathString(end) ? end : moment(Number(end)) }
      : undefined;
  try {
    const localItems = localStorage.getItem(LOCALE_KEY);
    if (localItems) {
      items = _.map(JSON.parse(localItems), (item, idx) => {
        let formValues = item.formValues || {};
        // 如果是绝对时间则设置默认值 last 1 hour
        if (!isMathString(formValues.query?.range?.start) || !isMathString(formValues.query?.range?.end)) {
          const parsed = parseRange({
            start: formValues.query?.range?.start,
            end: formValues.query?.range?.end,
          });
          if (parsed.start && parsed.end) {
            _.set(formValues, 'query.range', {
              start: parsed.start,
              end: parsed.end,
            });
          } else {
            _.set(formValues, 'query.range', {
              start: 'now-1h',
              end: 'now',
            });
          }
        }
        if (searchRange) {
          _.set(item, 'formValues.query.range', searchRange);
        }
        return {
          ...item,
          name: item.name || `Query ${idx + 1}`,
          isInited: false,
        };
      });
    }
  } catch (e) {
    console.warn(e);
  }
  if (!items.length) {
    items = [
      {
        key: DEFAULT_ACTIVE_KEY,
        name: 'Query 1',
        isInited: false,
        formValues: searchRange ? { ...defaultFormValues, query: { range: searchRange } } : { ...defaultFormValues },
      },
    ];
  }

  if (formValues) {
    const { logMode, organizeFields, ...query } = formValues.query;
    let item = items.find((candidate) => formValuesIsInItems(formValues, [candidate]));
    if (item && isESIndexPattern(formValues)) {
      // 复用页签时用链接中的索引模式重新解析，避免将分享列写到旧索引。
      item.formValues.query = { ...query, range: query.range ?? item.formValues.query.range };
    } else if (item) {
      // 部分数据源会把快照中的旧选列当成 URL 参数写回缓存。观测云用表单本身保存选列。
      const omitKeys = formValues.datasourceCate === DatasourceCateEnum.guance ? ['logMode'] : ['logMode', 'organizeFields'];
      item.formValues.query = _.omit(item.formValues.query, omitKeys);
      if (query.range) item.formValues.query.range = query.range;
    } else {
      item = {
        key: _.uniqueId(`${getUUID()}-`),
        name: `Query ${items.length + 1}`,
        isInited: false,
        formValues: { ...formValues, query },
      };
      items.push(item);
    }
    if (organizeFields !== undefined) {
      item.sharedDisplay = { logMode, organizeFields };
      if (formValues.datasourceCate === DatasourceCateEnum.guance) item.formValues.query.organizeFields = organizeFields;
    }
  }
  return items;
}

export function setLocalItems(items: any) {
  try {
    localStorage.setItem(
      LOCALE_KEY,
      JSON.stringify(
        _.map(items, (item) => {
          // isNewTab 是新增页签的运行时标记，持久化会导致刷新后误判为新增而不自动查询
          return _.omit(item, ['isInited', 'isNewTab', 'sharedDisplay']);
        }),
      ),
    );
  } catch (e) {
    console.warn(e);
  }
}
