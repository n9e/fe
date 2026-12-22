/*
 * Copyright 2022 Nightingale Team
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 */
import React, { useContext } from 'react';
import { Input, Button, Modal, Space, message } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { removeDashboards } from '@/services/dashboardV2';
import { ListAddButton, ListImportButton, ListMoreButton } from '@/components/ListActionButtons';
import RefreshIcon from '@/components/RefreshIcon';
import TableColumnSelect from '@/components/TableColumnSelect';
import { CommonStateContext } from '@/App';
import { BusinessGroupSelectWithAll } from '@/components/BusinessGroup';
import FormModal from './FormModal';
import Import, { ModalType } from './Import';
import BatchClone from './BatchClone';

interface IProps {
  gids?: string;
  canManageInGroup: boolean;
  selectRowKeys: number[];
  setSelectRowKeys: (keys: number[]) => void;
  refreshList: () => void;
  searchVal: string;
  onSearchChange: (val: string) => void;
  visibleColumns: string[];
  setVisibleColumns: (val: string[]) => void;
  columnOptions: { label: string; value: string; order?: number }[];
  selectedBusinessGroup?: number[];
  setSelectedBusinessGroup: (val?: number[]) => void;
}

export default function Header(props: IProps) {
  const { businessGroup, busiGroups } = useContext(CommonStateContext);
  const { t } = useTranslation('dashboard');
  const {
    gids,
    canManageInGroup,
    selectRowKeys,
    setSelectRowKeys,
    refreshList,
    searchVal,
    onSearchChange,
    visibleColumns,
    setVisibleColumns,
    columnOptions,
    selectedBusinessGroup,
    setSelectedBusinessGroup,
  } = props;
  const [importData, setImportData] = React.useState<{
    visible: boolean;
    busiId?: number;
    type?: ModalType;
  }>({
    visible: false,
  });

  return (
    <>
      <div className='flex items-start justify-between gap-3'>
        <Space wrap className='min-w-0 flex-1'>
          <RefreshIcon
            onClick={() => {
              refreshList();
            }}
          />
          <Input
            className={'searchInput'}
            value={searchVal}
            onChange={(e) => {
              onSearchChange(e.target.value);
            }}
            prefix={<SearchOutlined />}
            placeholder={t('search_placeholder')}
          />
          {gids === '-1' && <BusinessGroupSelectWithAll value={selectedBusinessGroup} onChange={setSelectedBusinessGroup} mode='multiple' />}
        </Space>
        <Space className='shrink-0'>
          {canManageInGroup && (
            <Button.Group>
              <ListAddButton onClick={() => FormModal({ action: 'create', busiId: businessGroup.id, onOk: refreshList })} />
              <ListMoreButton>
                <ul className='ant-dropdown-menu'>
                  <li
                    className='ant-dropdown-menu-item'
                    onClick={() => {
                      if (selectRowKeys.length) {
                        BatchClone({
                          board_ids: selectRowKeys,
                          busiGroups,
                          onOk: () => {
                            setSelectRowKeys([]);
                          },
                        });
                      } else {
                        message.warning(t('batch.noSelected'));
                      }
                    }}
                  >
                    <span>{t('common:btn.batch_clone')}</span>
                  </li>
                  <li
                    className='ant-dropdown-menu-item'
                    onClick={() => {
                      if (selectRowKeys.length) {
                        Modal.confirm({
                          title: t('common:confirm.delete'),
                          onOk: async () => {
                            removeDashboards(selectRowKeys).then(() => {
                              message.success(t('common:success.delete'));
                              setSelectRowKeys([]);
                              refreshList();
                            });
                          },
                        });
                      } else {
                        message.warning(t('batch.noSelected'));
                      }
                    }}
                  >
                    <span>{t('common:btn.batch_delete')}</span>
                  </li>
                </ul>
              </ListMoreButton>
            </Button.Group>
          )}
          {canManageInGroup && <ListImportButton onClick={() => setImportData({ visible: true, busiId: businessGroup.id, type: 'ImportBuiltin' })} />}
          <TableColumnSelect options={columnOptions} value={visibleColumns} onChange={setVisibleColumns} sortable={false} showAll buttonText='' buttonSize='middle' />
        </Space>
      </div>
      {importData.busiId && importData.type && (
        <Import
          visible={importData.visible}
          busiId={importData.busiId}
          type={importData.type}
          onOk={() => {
            setImportData({
              ...importData,
              visible: false,
            });
            refreshList();
          }}
        />
      )}
    </>
  );
}
