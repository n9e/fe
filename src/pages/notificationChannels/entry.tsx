import React from 'react';

import { IS_ENT } from '@/utils/constant';
// @ts-ignore 商业版模块由 plusResolve 解析，开源版复用默认占位。
import NotificationChannelAdd from 'plus:/parcels/NotificationChannels/ChannelAdd';

import './locale';
import { NS } from './constants';
import Add from './pages/Add';

const ListNG = React.lazy(() => import('./pages/ListNG'));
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
      component: IS_ENT ? NotificationChannelAdd : Add,
      exact: true,
    },
    {
      path: `/${NS}/edit/:id`,
      component: Edit,
      exact: true,
    },
  ],
};
