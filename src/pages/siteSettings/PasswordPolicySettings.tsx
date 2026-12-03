import React, { useContext, useEffect, useState } from 'react';
import { Alert, Button, Card, Checkbox, Col, Form, InputNumber, message, Row, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import { CommonStateContext } from '@/App';
import { getPasswordPolicy, PasswordPolicy, passwordTypes, refreshPasswordPolicyHints } from './passwordPolicy';
import { putPasswordPolicy } from './services';

export default function PasswordPolicySettings() {
  const { t } = useTranslation('siteInfo');
  const { profile } = useContext(CommonStateContext);
  const canEdit = profile?.admin || !!profile?.roles?.includes('Admin');
  const [policy, setPolicy] = useState<PasswordPolicy>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getPasswordPolicy()
      .then((current) => {
        if (active) setPolicy(current);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  const save = async (value: PasswordPolicy) => {
    setSaving(true);
    try {
      const result = await putPasswordPolicy(JSON.stringify(value));
      if (result?.success !== true || result.err !== '') {
        message.error(t('passwordPolicy.saveFailed'));
        return;
      }
      setPolicy(value);
      refreshPasswordPolicyHints();
      message.success(t('common:success.save'));
    } catch (error) {
      const serverError = (error as { data?: { err?: string } })?.data?.err;
      message.error(serverError || t('passwordPolicy.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const lengthRule = { type: 'integer' as const, required: true, min: 8, max: 64 };

  return (
    <Card title={t('passwordPolicy.title')} loading={loading}>
      {!loading && !policy && (
        <Alert
          type='error'
          showIcon
          message={t('passwordPolicy.loadFailed')}
          action={
            <Button
              size='small'
              onClick={() => {
                setLoading(true);
                setLoadAttempt((attempt) => attempt + 1);
              }}
            >
              {t('passwordPolicy.retry')}
            </Button>
          }
        />
      )}
      {policy?.needs_repair && <Alert type='warning' showIcon message={t('passwordPolicy.repair')} style={{ marginBottom: 16 }} />}
      {policy && (
        <Form layout='vertical' initialValues={policy} disabled={!canEdit || saving} onFinish={save}>
          <Row gutter={16}>
            <Col xs={24} sm={8}>
              <Form.Item name='min_length' label={t('passwordPolicy.minLength')} rules={[lengthRule]}>
                <InputNumber min={8} max={64} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name='max_length'
                label={t('passwordPolicy.maxLength')}
                dependencies={['min_length']}
                rules={[
                  lengthRule,
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      return value < getFieldValue('min_length') ? Promise.reject(new Error(t('passwordPolicy.invalidRange'))) : Promise.resolve();
                    },
                  }),
                ]}
              >
                <InputNumber min={8} max={64} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name='min_types' label={t('passwordPolicy.minTypes')}>
                <Select options={[0, 1, 2, 3, 4].map((value) => ({ value, label: value || t('passwordPolicy.noMinTypes') }))} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name='required_types' label={t('passwordPolicy.requiredTypes')}>
            <Checkbox.Group options={passwordTypes.map((value) => ({ value, label: t(`passwordPolicy.types.${value}`) }))} />
          </Form.Item>
          {canEdit && (
            <Button type='primary' htmlType='submit' loading={saving}>
              {t('common:btn.save')}
            </Button>
          )}
        </Form>
      )}
    </Card>
  );
}
