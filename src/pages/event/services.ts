import _ from 'lodash';
import request from '@/utils/request';
import { RequestMethod } from '@/store/common';

// options.silence: the caller renders errors itself (no global toast, no in-page 403 takeover)
export function getEvents(params, options?: { silence?: boolean }) {
  let url = '/api/n9e/alert-cur-events/list';
  if (import.meta.env.VITE_IS_PRO === 'true') {
    url = '/api/n9e-plus/alert-cur-events/list';
  }
  return request(url, {
    method: RequestMethod.Get,
    params,
    silence: options?.silence,
  });
}
