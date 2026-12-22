import React from 'react';
import { useHistory } from 'react-router-dom';
import { ListAddButton } from '@/components/ListActionButtons';

export default function RuleAddButton({ path, state }: { path: string; state?: unknown }) {
  const history = useHistory();
  return <ListAddButton onClick={() => history.push(path, state)} />;
}
