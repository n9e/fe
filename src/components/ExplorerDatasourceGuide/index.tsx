import React, { useContext, useEffect } from 'react';
import { Alert, Button, Spin } from 'antd';
import { useRequest } from 'ahooks';
import { matchPath, useHistory } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { CommonStateContext, type ICommonState } from '@/App';
import { getAuthorizedDatasourceCates } from '@/components/AdvancedWrap/utils';
import EmptyGuide from '@/components/EmptyGuide';
import { dynamicPackages } from '@/utils';
import { IS_ENT } from '@/utils/constant';
import request from '@/utils/request';
import { ExplorerType, filterExplorerDatasources } from './availability';
import './style.less';

const enterpriseAddPaths: Record<ExplorerType, string> = {
  metric: '/settings/source/timeseries',
  logging: '/settings/source/log',
  prometheus: '/settings/datasource/add/prometheus',
};

export function useExplorerDatasources(type: ExplorerType) {
  const { datasourceList, datasourceCateOptions, groupedDatasourceList } = useContext(CommonStateContext);
  const sources = type === 'prometheus' ? groupedDatasourceList.prometheus ?? [] : datasourceList;
  // 只刷新分组列表时，平铺列表可能还留着已移除的数据源类型。
  const configuredCategories = datasourceCateOptions.filter(({ value }) => groupedDatasourceList[value]?.length);
  const datasources = filterExplorerDatasources(sources, type, configuredCategories);
  const guide = datasources.length ? null : <ExplorerDatasourceGuide type={type} />;
  return { datasources, guide };
}

// 全局列表在加载失败时也会返回 []，只在空状态下核实一次，再决定是否提示添加。
async function confirmDatasourceList(): Promise<ICommonState['datasourceList']> {
  const res = await request('/api/n9e/datasource/brief', { method: 'GET', silence: true });
  if (!res || res.err || res.error || (res.dat !== null && !Array.isArray(res.dat))) {
    throw new Error('Invalid datasource list response');
  }
  return res.dat ?? [];
}

function ExplorerDatasourceGuide({ type }: { type: ExplorerType }) {
  const { t } = useTranslation('explorerDatasourceGuide');
  const history = useHistory();
  const { profile, groupedDatasourceList, feats, isPlus, reloadDatasourceList } = useContext(CommonStateContext);
  const { loading: reloading, run: reload } = useRequest(async () => reloadDatasourceList(), { manual: true });
  const {
    data: hasDatasource,
    loading,
    error,
  } = useRequest(
    async () => {
      const cached = Object.values(groupedDatasourceList).flat();
      const sources = cached.length ? cached : await confirmDatasourceList();
      return filterExplorerDatasources(sources, type, getAuthorizedDatasourceCates(feats, isPlus), isPlus).length > 0;
    },
    { refreshDeps: [type, groupedDatasourceList, feats, isPlus] },
  );
  useEffect(() => {
    // 查询选择器仍为空，但已确认有可用数据源时，用现有入口同步列表和类型选项。
    if (hasDatasource) reload();
  }, [hasDatasource, reload]);
  const enterprisePath = enterpriseAddPaths[type];
  // 独立前端也可以用 advanced 模式启动，此时没有企业版 Settings 路由。
  const hasEnterpriseRoute = IS_ENT && dynamicPackages().some(({ routes }) => routes.some(({ path }) => matchPath(enterprisePath, { path, exact: true })));
  const canAdd = !!profile?.roles?.includes('Admin') || (hasEnterpriseRoute && !!profile?.admin);

  const addDatasource = () => {
    if (hasEnterpriseRoute) {
      history.push(enterprisePath);
    } else {
      history.push('/datasources', { openAddModal: true, explorerType: type });
    }
  };

  return (
    <div className='n9e explorer-datasource-guide'>
      <div className='min-h-full flex items-center justify-center rounded-lg fc-border bg-fc-100 px-4 py-8'>
        {loading || reloading ? (
          <div role='status'>
            <Spin tip={t('loading')} />
          </div>
        ) : error || hasDatasource ? (
          <Alert type='error' showIcon message={t('failed')} action={<Button onClick={reload}>{t('retry')}</Button>} />
        ) : (
          <EmptyGuide
            title={t(`${type}.title`)}
            description={
              <>
                {t(`${type}.description`)}
                {!canAdd && <div>{t('contact_admin')}</div>}
              </>
            }
            actions={
              canAdd && (
                <Button type='primary' onClick={addDatasource}>
                  {t('add')}
                </Button>
              )
            }
          />
        )}
      </div>
    </div>
  );
}
