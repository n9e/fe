import React, { useContext } from 'react';
import { Input, Row, Col, Button, Space, Form, Empty, Alert } from 'antd';
import { MenuOutlined, EyeOutlined, EyeInvisibleOutlined, InfoCircleOutlined, BugOutlined, DeleteOutlined } from '@ant-design/icons';
import { FormListFieldData } from 'antd/lib/form/FormList';
import { SortableContainer, SortableElement, SortableHandle } from 'react-sortable-hoc';
import { arrayMoveImmutable } from 'array-move';
import _ from 'lodash';
import { useTranslation } from 'react-i18next';
import { useDeepCompareEffect } from 'ahooks';

import { CommonStateContext } from '@/App';
import InputGroupWithFormItem from '@/components/InputGroupWithFormItem';
import DocumentDrawer from '@/components/DocumentDrawer';

import EyeSwitch from '../../Components/EyeSwitch';
import Collapse, { Panel } from '../../Components/Collapse';
import useColumns from './useColumns';
import UsageDocs from '@/components/UsageDocs';

interface Value {
  fields?: string[];
  excludeByName?: {
    [index: string]: boolean;
  };
  indexByName?: {
    [index: string]: number;
  };
  renameByName?: {
    [index: string]: string;
  };
}

interface IProps {
  field: FormListFieldData;
  onClose: () => void;
  value?: Value;
  onChange?: (value: Value) => void;
}

const SortableBody = SortableContainer(({ children }: { children: React.ReactNode }) => {
  return <div>{children}</div>;
});
const SortableItem = SortableElement(({ children }: { children: React.ReactNode }) => <div style={{ marginBottom: 8 }}>{children}</div>);
const DragHandle = SortableHandle(() => <Button icon={<MenuOutlined />} />);

function indexFields(fields: string[]): Record<string, number> {
  return Object.fromEntries(fields.map((field, index) => [field, index]));
}

export default function OrganizeFields(props: IProps) {
  const { t, i18n } = useTranslation('dashboard');
  const { darkMode } = useContext(CommonStateContext);
  const { field, onClose, value, onChange } = props;
  const { name, key, ...resetField } = field;
  const { columns, error, hasFieldFilter } = useColumns({ fieldName: field.name });
  const fields = value?.fields ?? [];
  const savedOrder = _.sortBy(Object.keys(value?.indexByName ?? {}), (fieldName) => value?.indexByName?.[fieldName]);
  const fieldOrder: string[] = _.union(savedOrder, fields);

  useDeepCompareEffect(() => {
    if (!value || !columns) {
      return;
    }
    const availableFields = hasFieldFilter ? columns : _.union(fields, columns);
    const nextFields = _.union(_.intersection(fieldOrder, availableFields), columns);
    if (_.isEqual(fields, nextFields)) return;

    const nextOptions = { ...value, fields: nextFields };
    if (hasFieldFilter && _.difference(fields, columns).length > 0) {
      // fields 只存当前可整理的列。记住暂时被筛掉的列的位置，切回时仍按用户的顺序排列。
      nextOptions.indexByName = indexFields(fieldOrder);
    }
    onChange?.(nextOptions);
  }, [columns, hasFieldFilter, fields, fieldOrder]);

  return (
    <Collapse>
      <Panel
        header={t('transformations.organize.title')}
        extra={
          <Space size={2}>
            <UsageDocs>
              <Button
                icon={<InfoCircleOutlined />}
                type='text'
                size='small'
                onClick={() => {
                  DocumentDrawer({
                    language: i18n.language === 'zh_CN' ? 'zh_CN' : 'en_US',
                    darkMode,
                    title: t('transformations.organize.title'),
                    documentPath: '/n9e-docs/transformations/organize',
                  });
                }}
              />
            </UsageDocs>
            {/* <Button icon={<BugOutlined />} type='text' size='small' /> */}
            <Form.Item {...resetField} name={[name, 'disabled']} noStyle>
              <EyeSwitch />
            </Form.Item>
            <Button
              icon={<DeleteOutlined />}
              type='text'
              size='small'
              onClick={() => {
                onClose();
              }}
            />
          </Space>
        }
      >
        {error ? (
          <Alert message={error} type='error' />
        ) : (
          <SortableBody
            useDragHandle
            helperClass='n9e-dashboard-editor-transformationNG-organizeFields-row-dragging'
            onSortEnd={({ oldIndex, newIndex }) => {
              const from = fieldOrder.indexOf(fields[oldIndex]);
              const to = fieldOrder.indexOf(fields[newIndex]);
              if (from < 0 || to < 0 || from === to) return;
              const newOrder = arrayMoveImmutable(fieldOrder, from, to);
              onChange?.({ ...value, fields: _.intersection(newOrder, fields), indexByName: indexFields(newOrder) });
            }}
          >
            {fields.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              fields.map((field, index) => {
                const exclude = _.find(value?.excludeByName, (val, key) => {
                  return key === field;
                });
                const rename = _.find(value?.renameByName, (val, key) => {
                  return key === field;
                });
                return (
                  <SortableItem key={field} index={index}>
                    <Row gutter={8}>
                      <Col flex='32px'>
                        <DragHandle />
                      </Col>
                      <Col flex='32px'>
                        <Button
                          icon={exclude ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                          onClick={() => {
                            onChange &&
                              onChange({
                                ...(value || {}),
                                excludeByName: {
                                  ...(value?.excludeByName || {}),
                                  [field]: !exclude,
                                },
                              });
                          }}
                        />
                      </Col>
                      <Col flex='auto'>
                        <InputGroupWithFormItem label={field}>
                          <Input
                            value={rename}
                            onChange={(e) => {
                              onChange &&
                                onChange({
                                  ...(value || {}),
                                  renameByName: {
                                    ...(value?.renameByName || {}),
                                    [field]: e.target.value,
                                  },
                                });
                            }}
                          />
                        </InputGroupWithFormItem>
                      </Col>
                    </Row>
                  </SortableItem>
                );
              })
            )}
          </SortableBody>
        )}
      </Panel>
    </Collapse>
  );
}
