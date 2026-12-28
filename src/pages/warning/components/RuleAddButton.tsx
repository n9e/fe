import React from 'react';
import { useHistory } from 'react-router-dom';
import { ListAddButton } from '@/components/ListActionButtons';

export default function RuleAddButton({ path }: { path: string }) {
  const history = useHistory();
  return <ListAddButton onClick={() => history.push(path)} />;
}
