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
import { Moment } from 'moment';
import type { SizeType } from 'antd/lib/config-provider/SizeContext';

export type TDurationUnit =
  | 'year'
  | 'years'
  | 'y'
  | 'month'
  | 'months'
  | 'M'
  | 'week'
  | 'weeks'
  | 'isoWeek'
  | 'w'
  | 'day'
  | 'days'
  | 'd'
  | 'hour'
  | 'hours'
  | 'h'
  | 'minute'
  | 'minutes'
  | 'm'
  | 'second'
  | 'seconds'
  | 's'
  | 'millisecond'
  | 'milliseconds'
  | 'ms'
  | 'quarter'
  | 'quarters'
  | 'Q';

export interface ITimeOption {
  start: string;
  end: string;
  display: string;
}

export interface IRawTimeRange {
  start: string | Moment;
  end: string | Moment;
  refreshFlag?: string; // 用于自动刷新场景
}

export interface ITimeRangePickerProps {
  resolvedRange?: IRawTimeRange; // Actual query bounds, when supplied by the page
  timeRangeTooltip?: React.ReactNode;
  timeRangeTooltipInteractive?: boolean; // Keep hover content with links reachable until the pointer leaves it
  noBorder?: boolean; // 用户 trigger button 的 type，noBorder 表示 type="text"
  limitHour?: number; // 最多可从当前时刻回溯的小时数；不是起止时间跨度限制
  style?: object;
  localKey?: string;
  value?: IRawTimeRange;
  dateFormat?: string;
  onChange?: (value: IRawTimeRange) => void;
  placeholder?: string;
  emptyLabel?: string; // Display the meaning of an unset optional time filter
  allowClear?: boolean;
  onClear?: () => void;
  label?: React.ReactElement;
  extraFooter?: (fn: Function) => React.ReactElement; // 底部右侧额外的内容
  disabled?: boolean;
  size?: SizeType; // trigger button size
  ajustTimeOptions?: (options: ITimeOption[]) => ITimeOption[];
  showTimezone?: boolean; // 是否显示时区选择
  timezone?: string; // 时区值，默认值为当前时区
  onTimezoneChange?: (value: string) => void;
  showSecond?: boolean; // 是否显示秒选择，默认不显示
  showMillisecond?: boolean; // 是否在 input 回填值中显示毫秒（固定为 000），默认不显示
  onVisibleChange?: (visible: boolean) => void;
}

export interface ITimeRangePickerWithRefreshProps extends ITimeRangePickerProps {
  refreshAlign?: 'start' | 'end';
  /**
   * live（默认）支持手动刷新，按所选频率启动定时器。
   * settings 仅配置刷新频率，隐藏手动刷新按钮。
   * external 保留手动刷新和频率选择，由调用方负责定时刷新（如嵌入的 Grafana）。
   */
  refreshMode?: 'live' | 'settings' | 'external';
  refreshTooltip?: string;
  intervalTooltip?: React.ReactNode;
  timeRangeTooltip?: React.ReactNode;
  showRefreshButton?: boolean;
  intervalSeconds?: number;
  intervalOptions?: Record<number, string>;
  onIntervalSecondsChange?: (value: number) => void;
  loading?: boolean;
  onRefresh?: () => void | Promise<unknown>;
}
