import React from 'react';
import Headers from '../items/Headers';

export default function DatasourceHeaders({ cate }: { cate: string }) {
  return <Headers name={['settings', `${cate}.headers`]} />;
}
