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
import moment from 'moment';

import getFontFamily from './getFontFamily';
// @ts-ignore
import { AdvancedDatasourceCateEnum } from 'plus:/types';

export const PAGE_SIZE = 15;
export const PAGE_SIZE_MAX = 100000;
export const PAGE_SIZE_OPTION = 20;
export const PAGE_SIZE_OPTION_LARGE = 150;

export const randomColor = ['pink', 'red', 'yellow', 'orange', 'cyan', 'green', 'blue', 'purple', 'geekblue', 'magenta', 'volcano', 'gold', 'lime'];

export const priorityColor = ['red', 'orange', 'blue'];
// 主题色
export const chartColor = ['#c23531', '#2f4554', '#61a0a8', '#d48265', '#91c7ae', '#749f83', '#ca8622', '#bda29a', '#6e7074', '#546570', '#c4ccd3'];
export const METRICS = {
  TOTAL: 'total',
  ERROR: 'error',
  LATENCY: 'latency',
};

export const chartDefaultOptions = {
  color: chartColor,
  xAxis: { data: [] },
  yAxis: {},
  series: [],
  tooltip: {
    show: true,
    trigger: 'axis',
    textStyle: {
      fontSize: 12,
      lineHeight: 12,
    },
  },
  grid: {
    left: '2%',
    right: '1%',
    top: '20',
    bottom: '20',
  },
  legend: {
    lineStyle: {
      width: 1,
    },
  },
  animation: false,
};

export enum BaseDatasourceCateEnum {
  prometheus = 'prometheus',
  elasticsearch = 'elasticsearch',
  opensearch = 'opensearch',
  iotdb = 'iotdb',
  tdengine = 'tdengine',
  loki = 'loki',
  ck = 'ck',
  mysql = 'mysql',
  pgsql = 'pgsql',
  doris = 'doris',
  victorialogs = 'victorialogs',
}

export const DatasourceCateEnum = { ...BaseDatasourceCateEnum, ...AdvancedDatasourceCateEnum };
export type DatasourceCateEnum = BaseDatasourceCateEnum | AdvancedDatasourceCateEnum;
export const IS_PLUS = import.meta.env.VITE_IS_ENT === 'true' || import.meta.env.VITE_IS_PRO === 'true';
export const DEV_LOG_ANALYSIS_SKILL = import.meta.env.DEV && import.meta.env.VITE_LOG_ANALYSIS_SKILL?.trim();
export const N9E_PATHNAME = IS_PLUS ? 'n9e-plus' : 'n9e';
export const IS_ENT = import.meta.env.VITE_IS_ENT === 'true';
export const AccessTokenKey = 'access_token';
export const PRIMARY_COLOR = '#6C53B1';
export const SIZE = 8;
export const FONT_FAMILY = getFontFamily();
export const THEME = {
  light: {
    text: {
      primary: '#333',
    },
    gridColor: 'rgba(0, 10, 23, 0.09)',
  },
  dark: {
    text: {
      primary: '#fff',
    },
    gridColor: 'rgba(240, 250, 255, 0.09)',
  },
};
export const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export const daysOfWeek = [0, 1, 2, 3, 4, 5, 6];
export const SIZE_CONFIG = {
  gap: 8,
  formItemHeight: 32,
};
export const V8_BETA_14_TS = moment('2025-06-20 00:00:00').unix(); // v8 beta 14 的发布时间，当安装时间晚于这个版本时间则隐藏一些弃用的菜单
export const LANGUAGE_MAP = {
  zh_CN: '简体',
  zh_HK: '繁體',
  en_US: 'En',
  ja_JP: '日本語',
  ru_RU: 'Русский',
  id_ID: 'Bahasa Indonesia',
  es_ES: 'Español',
  pt_BR: 'Português (Brasil)',
  ko_KR: '한국어',
  fr_FR: 'Français',
};

// 拉丁字母语言的词比中文长，菜单需要更宽才不折行
export const WIDE_MENU_LANGS: string[] = ['en_US', 'ru_RU', 'pt_BR', 'es_ES', 'id_ID', 'fr_FR'];
