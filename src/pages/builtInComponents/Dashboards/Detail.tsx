import React from 'react';
import { useLocation } from 'react-router-dom';
import queryString from 'query-string';
import Detail from '@/pages/dashboard/Detail/Detail';
import HeaderActions from './HeaderActions';

export default function index() {
  const { search } = useLocation<any>();
  const query = queryString.parse(search);
  const id = typeof query.__uuid__ === 'string' ? query.__uuid__ : undefined;

  return <Detail isPreview isBuiltin gobackPath='/components' builtinParams={id} headerLeadingActions={id ? <HeaderActions uuid={id} /> : undefined} hideGoBack hideGoList />;
}
