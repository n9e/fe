import React from 'react';

import './locale';
import { NS } from './constants';

const ListNG = React.lazy(() => import('./pages/ListNG'));
// 商业版另有新建页时用商业版页面。开源占位模块没有这个组件，仍用本地新建页，不会请求商业接口。
const Add = React.lazy(() =>
  import('plus:/parcels/NotificationChannels/ChannelAdd')
    .then((mod: { NotificationChannelAdd?: React.ComponentType }) => {
      if (typeof mod.NotificationChannelAdd === 'function') {
        return { default: mod.NotificationChannelAdd };
      }
      return import('./pages/Add');
    })
    .catch(() => import('./pages/Add')),
);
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
