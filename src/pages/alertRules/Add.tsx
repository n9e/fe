/*
 * Copyright 2022 Nightingale Team
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useLocation } from 'react-router-dom';
import queryString from 'query-string';
import _ from 'lodash';
import PageLayout from '@/components/pageLayout';
import { generateQueryNameByIndex } from '@/components/QueryName';
import Form from './FormNG';
import { defaultValues } from './Form/constants';
import { useRuleReturn } from './useRuleReturn';
import { IS_PLUS } from '@/utils/constant';
// @ts-ignore
import * as alertUtils from 'plus:/parcels/AlertRule/utils';

export default function Add() {
  const { t } = useTranslation('alertRules');
  const { bgid } = useParams<{ bgid: string }>();
  const location = useLocation();
  const { backPath, returnToList } = useRuleReturn();
  const query = queryString.parse(location.search);
  let initialValues: any = undefined;

  // 2024-09-03 支持从采集测试里快速创建告警规则，目前只支持 prometheus 数据源，会携带 promql 参数
  if (query.promql) {
    const promqls = _.isArray(query.promql) ? query.promql : [query.promql];
    initialValues = {
      ...defaultValues,
      group_id: Number(bgid),
      rule_config: {
        version: 'v2',
        queries: _.map(promqls, (promql, idx) => {
          return {
            query: promql,
            ref: generateQueryNameByIndex(idx),
          };
        }),
        triggers: [
          {
            mode: 0,
            expressions: [
              {
                ref: 'A',
                comparisonOperator: '>',
                value: 0,
                logicalOperator: '&&',
              },
            ],
            severity: 2,
          },
        ],
      },
    };
  }

  // 商业版页面带参数新建规则（如从 AI 应用页新建告警），由 plus 根据 URL 参数给出规则类型和条件
  const plusValues = IS_PLUS && _.isFunction(alertUtils.getInitialValuesBySearch) ? alertUtils.getInitialValuesBySearch(location.search) : undefined;
  if (plusValues) {
    initialValues = {
      ...defaultValues,
      group_id: Number(bgid),
      ...plusValues,
    };
  }

  return (
    <PageLayout title={t('title')} showBack backPath={backPath}>
      <div className='n9e h-full overflow-hidden p-0'>
        <Form onCancel={returnToList} onSuccess={returnToList} initialValues={initialValues} />
      </div>
    </PageLayout>
  );
}
