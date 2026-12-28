import React, { useId } from 'react';
import { Form, Tooltip } from 'antd';
import type { FormProps } from 'antd';
import { DownOutlined, QuestionCircleOutlined } from '@ant-design/icons';

type DatasourceFormProps = React.PropsWithChildren<Pick<FormProps, 'form' | 'initialValues' | 'onFieldsChange' | 'onFinish'>>;

export function DatasourceForm({ children, ...props }: DatasourceFormProps) {
  const id = useId();
  const revealErrors = () => {
    // Ant Design updates validation classes after onFinishFailed. Open disclosures before scrolling.
    requestAnimationFrame(() => {
      const errors = document.getElementById(id)?.querySelectorAll<HTMLElement>('.ant-form-item-has-error');
      errors?.forEach((field) => {
        let panel = field.closest('details');
        while (panel) {
          panel.open = true;
          panel = panel.parentElement?.closest('details') ?? null;
        }
      });
      errors?.[0]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };
  return (
    <Form {...props} id={id} className='settings-source-form datasource-editor' layout='vertical' onFinishFailed={revealErrors}>
      {children}
    </Form>
  );
}

interface SectionProps {
  title: React.ReactNode;
  children: React.ReactNode;
  help?: React.ReactNode;
  extra?: React.ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  required?: boolean;
}

export function FormSection({ title, help, extra, collapsible, defaultOpen, required, children }: SectionProps) {
  const heading = (
    <h2 className='datasource-section-title'>
      {required && (
        <span className='datasource-section-required' aria-hidden='true'>
          *
        </span>
      )}
      {title}
      {help && (
        <Tooltip title={help} overlayClassName='datasource-form-tooltip' trigger={['hover', 'focus']}>
          <QuestionCircleOutlined tabIndex={0} />
        </Tooltip>
      )}
    </h2>
  );
  const body = <div className='datasource-section-body'>{children}</div>;

  if (collapsible) {
    return (
      <details className='datasource-section' open={defaultOpen}>
        <summary className='datasource-section-header'>
          {heading}
          {extra}
          <DownOutlined className='datasource-section-chevron' />
        </summary>
        {body}
      </details>
    );
  }
  return (
    <section className='datasource-section'>
      <header className='datasource-section-header'>
        {heading}
        {extra}
      </header>
      {body}
    </section>
  );
}

export function AddressCard({ children, tone = 'query' }: { children: React.ReactNode; tone?: 'query' | 'internal' | 'write' }) {
  return <div className={`datasource-address datasource-address-${tone}`}>{children}</div>;
}

export function FieldGrid({ children, columns = 2 }: { children: React.ReactNode; columns?: 2 | 3 }) {
  return <div className={`datasource-field-grid datasource-field-grid-${columns}`}>{children}</div>;
}
