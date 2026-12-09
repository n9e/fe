import React from 'react';

import './locale';
import { NS } from './constants';

const ListNG = React.lazy(() => import('./pages/ListNG'));
// 商业版另有新建页时用商业版页面。开源占位模块没有这个组件，仍用本地新建页，不会请求商业接口。
// 两条分支都返回函数组件。不能标成 ComponentType，否则类型检查会把 class 组件和开源页的函数组件当成同一种返回值。
const Add = React.lazy(async () => {
  try {
    const mod = await import('plus:/parcels/NotificationChannels/ChannelAdd');
    if (typeof mod.NotificationChannelAdd === 'function') {
      return { default: mod.NotificationChannelAdd };
    }
  } catch {
    // 开源构建没有这个模块时，用本地新建页。
  }
  const page = await import('./pages/Add');
  return { default: page.default };
});
const Edit = React.lazy(() => import('./pages/Edit'));

export default {
  routes: [
    {
      path: `/${NS}`,
      component: ListNG,
      exact: true,
    },
    {
      path: `/${NS}/add`,
      component: Add,
      exact: true,
    },
    {
      path: `/${NS}/edit/:id`,
      component: Edit,
      exact: true,
    },
  ],
};
