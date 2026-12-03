import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getPasswordPolicy, PasswordPolicy, passwordPolicyRefreshEvent, passwordTypes } from './passwordPolicy';

export default function PasswordPolicyHint() {
  const { t } = useTranslation('siteInfo');
  const [policy, setPolicy] = useState<PasswordPolicy>();

  useEffect(() => {
    let generation = 0;
    const refresh = () => {
      const request = ++generation;
      getPasswordPolicy(true)
        .then((current) => {
          if (request === generation) setPolicy(current);
        })
        .catch(() => undefined);
    };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener(passwordPolicyRefreshEvent, refresh);
    return () => {
      generation++;
      window.removeEventListener('focus', refresh);
      window.removeEventListener(passwordPolicyRefreshEvent, refresh);
    };
  }, []);

  if (!policy || policy.needs_repair) return null;

  const typeLabel = (kind: (typeof passwordTypes)[number]) => t(`passwordPolicy.types.${kind}`);
  const separator = t('passwordPolicy.typeSeparator');

  return (
    <>
      <div>{t('passwordPolicy.lengthHint', { min: policy.min_length, max: policy.max_length })}</div>
      {policy.min_types > 0 && <div>{t('passwordPolicy.minTypesHint', { count: policy.min_types, types: passwordTypes.map(typeLabel).join(separator) })}</div>}
      {policy.required_types.length > 0 && <div>{t('passwordPolicy.requiredTypesHint', { types: policy.required_types.map(typeLabel).join(separator) })}</div>}
    </>
  );
}
