import { useHistory, useLocation } from 'react-router-dom';
import { getPageFromSearch } from '@/utils/urlPage';

// Only an in-app transition from an embedded list carries this flag. Direct links,
// new tabs and standalone edits keep the normal alert rules destination.
export function useRuleReturn() {
  const { search, state } = useLocation<{ fromEmbeddedRules?: boolean }>();
  const history = useHistory();
  const returnToList = state?.fromEmbeddedRules ? history.goBack : undefined;
  const backPath = returnToList ? undefined : `/alert-rules?page=${getPageFromSearch(search)}`;
  return { backPath, returnToList };
}
