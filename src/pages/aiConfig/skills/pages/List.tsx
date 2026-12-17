import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { Alert, Button, Dropdown, Empty, Menu, Modal, Popconfirm, Spin, message } from 'antd';
import { DeleteOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { useRequest } from 'ahooks';
import moment from 'moment';
import _ from 'lodash';

import PageLayout from '@/components/pageLayout';

import { NS } from '../constants';
import { FileContent, Item, SkillDetail, deleteFile, deleteItem, getFile, getItem, getList, gitUpdate, importItem, importItemToUpdate, putItem } from '../services';
import { SkillTreeNode, SkillAuthValues } from '../types';
import { buildSkillTree, getSkillNodeKey, isMarkdownFile } from '../utils/tree';
import AddModal from './AddModal';
import DocumentPreviewPanel from './DocumentPreviewPanel';
import GitInstallModal from './GitInstallModal';
import GitReplaceConfigModal from './GitReplaceConfigModal';
import GitUpdateModal from './GitUpdateModal';
import { showGitOperationError } from './gitErrorModal';
import SkillDetailPanel from './SkillDetailPanel';
import SkillSidebar from './SkillSidebar';
import UploadSkillModal from './UploadSkillModal';
import './style.less';

export default function List() {
  const { t } = useTranslation(NS);
  const skillName = new URLSearchParams(useLocation().search).get('skill');

  const [searchValue, setSearchValue] = useState('');
  const [selectedNodeKey, setSelectedNodeKey] = useState<string>();
  const [expandedKeys, setExpandedKeys] = useState<string[]>([]);
  const [detailMap, setDetailMap] = useState<Record<number, SkillDetail | undefined>>({});
  const [detailLoadingMap, setDetailLoadingMap] = useState<Record<number, boolean>>({});
  const [addModalState, setAddModalState] = useState({ visible: false });
  const [mdFormat, setMdFormat] = useState<'formatted' | 'code'>('formatted');
  const [uploadModalVisible, setUploadModalVisible] = useState(false);
  const [gitInstallVisible, setGitInstallVisible] = useState(false);
  const [gitReplaceState, setGitReplaceState] = useState<{ visible: boolean; id?: number }>({ visible: false });
  const [gitUpdateState, setGitUpdateState] = useState<{ visible: boolean; id?: number }>({ visible: false });
  const [builtinGitUpdating, setBuiltinGitUpdating] = useState(false);

  const {
    data = [],
    loading,
    run,
    mutate,
  } = useRequest(getList, {
    refreshDeps: [],
  });

  const allTree = useMemo(() => buildSkillTree(data, detailMap), [data, detailMap]);
  const filteredSkills = useMemo(() => {
    return _.filter(data, (item) => _.includes(_.upperCase(item.name), _.upperCase(searchValue)));
  }, [data, searchValue]);
  // git 替换/更新弹窗回填授权用：memo 化以稳定引用，避免弹窗 effect 每次渲染重置表单。
  const gitReplaceDefaultAuth = useMemo<SkillAuthValues | undefined>(() => {
    const s = _.find(data, { id: gitReplaceState.id });
    return s ? { user_group_ids: s.user_group_ids, private: s.private } : undefined;
  }, [data, gitReplaceState.id]);
  const gitUpdateDefaultAuth = useMemo<SkillAuthValues | undefined>(() => {
    const s = _.find(data, { id: gitUpdateState.id });
    return s ? { user_group_ids: s.user_group_ids, private: s.private } : undefined;
  }, [data, gitUpdateState.id]);
  const filteredTree = useMemo(() => buildSkillTree(filteredSkills, detailMap).treeData, [filteredSkills, detailMap]);
  const selectedNode = selectedNodeKey ? allTree.nodeMap[selectedNodeKey] : undefined;
  const selectedSkill = selectedNode ? _.find(data, { id: selectedNode.skillId }) : undefined;
  const selectedSkillData = selectedSkill
    ? {
        ...selectedSkill,
        ...(detailMap[selectedSkill.id] || {}),
        // List payload is the source of truth for builtin in current API contract.
        builtin: selectedSkill.builtin,
      }
    : undefined;

  const { data: fileContent, loading: fileLoading } = useRequest<FileContent | undefined, any>(
    () => {
      if (selectedNode?.nodeType !== 'resource-file' || !selectedNode.file?.id) {
        return Promise.resolve(undefined);
      }
      return getFile(selectedNode.file.id);
    },
    {
      refreshDeps: [selectedNodeKey],
      ready: selectedNode?.nodeType === 'resource-file' && !!selectedNode.file?.id,
    },
  );

  useEffect(() => {
    if (_.isEmpty(data)) {
      if (loading) {
        return;
      }
      setSelectedNodeKey(undefined);
      setExpandedKeys([]);
      return;
    }

    if (!selectedNodeKey || !selectedNode || !selectedSkill) {
      const linkedNode = skillName ? Object.values(allTree.nodeMap).find((node) => node.nodeType === 'skill' && node.title === skillName) : undefined;
      handleSelectNode(linkedNode ?? allTree.treeData[0]);
      setMdFormat('formatted');
      return;
    }

    const rootKey = getSkillNodeKey(selectedNode.skillId);
    if (!_.includes(expandedKeys, rootKey)) {
      setExpandedKeys((prev) => _.uniq([...prev, rootKey]));
    }
  }, [allTree, data, loading, selectedNodeKey, selectedNode, selectedSkill, skillName]);

  function syncSkillToList(skill: Item) {
    mutate((prevData) => {
      if (!prevData) {
        return prevData;
      }

      return _.map(prevData, (item) => {
        if (item.id === skill.id) {
          return {
            ...item,
            ...skill,
            // Keep builtin stable to avoid detail payload overwriting it unexpectedly.
            builtin: item.builtin || skill.builtin,
          };
        }

        return item;
      });
    });
  }

  async function loadSkillDetail(skillId: number, force?: boolean) {
    if (!force && detailMap[skillId]) {
      return detailMap[skillId];
    }

    if (detailLoadingMap[skillId]) {
      return detailMap[skillId];
    }

    setDetailLoadingMap((prev) => ({
      ...prev,
      [skillId]: true,
    }));

    try {
      const detail = await getItem(skillId);
      setDetailMap((prev) => ({
        ...prev,
        [skillId]: detail,
      }));
      syncSkillToList(detail);
      return detail;
    } finally {
      setDetailLoadingMap((prev) => ({
        ...prev,
        [skillId]: false,
      }));
    }
  }

  async function refreshSkill(skillId: number) {
    await loadSkillDetail(skillId, true);
    await run();
  }

  async function handleImport(file: File | undefined, auth: SkillAuthValues) {
    if (!file) {
      return;
    }
    try {
      await importItem(file, auth);
      await run();
      message.success(t('upload_file_success'));
    } catch (_error) {
      message.error(t('upload_file_error'));
      throw _error;
    }
  }

  async function handleUpdateImport(skillId: number, file: File | undefined, auth: SkillAuthValues) {
    try {
      if (file) {
        await importItemToUpdate(skillId, file, auth);
      } else {
        const currentSkill = await getItem(skillId);
        await putItem(skillId, {
          ..._.pick(currentSkill, ['name', 'description', 'instructions', 'license', 'compatibility', 'allowed_tools', 'metadata']),
          enabled: currentSkill.enabled,
          user_group_ids: auth.user_group_ids ?? currentSkill.user_group_ids,
          private: auth.private ?? currentSkill.private ?? 1,
        });
      }
      await refreshSkill(skillId);
      message.success(file ? t('upload_file_success') : t('common:success.modify'));
    } catch (_error) {
      message.error(file ? t('upload_file_error') : t('modify_error'));
      throw _error;
    }
  }

  async function handleToggleEnabled(item: Item) {
    // 修改（含启停）必须有管理团队：无团队的存量 skill 需先「编辑」补齐团队再启停，
    // 与后端 aiSkillPut 的团队必填校验一致，避免直接切换触发 400。
    if (!item.user_group_ids || item.user_group_ids.length === 0) {
      message.warning(t('toggle_needs_team'));
      return;
    }
    const newEnabled = !item.enabled;
    await putItem(item.id, {
      ..._.pick(item, ['name', 'description', 'instructions', 'license', 'compatibility', 'allowed_tools', 'metadata', 'user_group_ids']),
      // 启停不改变可见范围，显式回传当前值（缺省兜底 1，避免 undefined 被 JSON 丢弃后
      // 被后端按零值 0 写成公共）。
      private: item.private ?? 1,
      enabled: newEnabled,
    });
    message.success(t('common:success.modify'));

    const nextItem = {
      ...item,
      enabled: newEnabled,
    };

    syncSkillToList(nextItem);
    setDetailMap((prev) => {
      const currentDetail = prev[item.id];
      if (!currentDetail) {
        return prev;
      }

      return {
        ...prev,
        [item.id]: {
          ...currentDetail,
          enabled: newEnabled,
        },
      };
    });
  }

  async function handleDeleteSkill(skillId: number) {
    await deleteItem(skillId);
    message.success(t('common:success.delete'));

    setDetailMap((prev) => _.omit(prev, [skillId]));
    mutate((prevData) => {
      if (!prevData) {
        return prevData;
      }
      return _.filter(prevData, (item) => item.id !== skillId);
    });
  }

  async function handleDeleteResource(skillId: number, fileId: number) {
    await deleteFile(fileId);
    message.success(t('common:success.delete'));
    await loadSkillDetail(skillId, true);
    setSelectedNodeKey(getSkillNodeKey(skillId));
  }

  async function handleBuiltinGitUpdate(skillId: number) {
    setBuiltinGitUpdating(true);
    try {
      await gitUpdate(skillId, {}, { silence: true });
      try {
        const detail = await getItem(skillId);
        const updatedAt = detail.updated_at ? moment.unix(detail.updated_at).format('YYYY-MM-DD HH:mm:ss') : '-';
        const commit = detail.git_info?.current_commit || '-';
        Modal.success({
          title: t('git.update_success_title'),
          content: (
            <div>
              <div className='flex items-baseline gap-2'>
                <span className='inline-block w-[5em] whitespace-nowrap text-right'>{t('common:table.update_at')}:</span>
                <span className='flex-1'>{updatedAt}</span>
              </div>
              <div className='flex items-baseline gap-2'>
                <span className='inline-block w-[5em] whitespace-nowrap text-right'>Commit:</span>
                <span className='break-all flex-1'>{commit}</span>
              </div>
            </div>
          ),
        });
      } catch (error) {
        console.error(error);
        Modal.success({ title: t('git.update_success_title') });
      }
      await refreshSkill(skillId);
    } catch (error) {
      showGitOperationError(t('git.error_update_title'), error, t('git.error_default_msg'));
    } finally {
      setBuiltinGitUpdating(false);
    }
  }

  function handleSelectNode(node: SkillTreeNode) {
    setSelectedNodeKey(node.key);
    setExpandedKeys((prev) => {
      const rootKey = getSkillNodeKey(node.skillId);
      return _.uniq([...prev, rootKey]);
    });
    loadSkillDetail(node.skillId);
  }

  function handleExpand(keys: string[], node: SkillTreeNode, expanded: boolean) {
    setExpandedKeys((prev) => {
      if (expanded) {
        return _.uniq([...prev, ...keys]);
      }
      return keys;
    });
    if (expanded && node.nodeType === 'skill') {
      loadSkillDetail(node.skillId);
    }
  }

  if (_.isEmpty(data)) {
    if (loading) {
      return (
        <PageLayout title={t('title')} doc='https://flashcat.cloud/docs/content/flashcat-monitor/nightingale-v9/usage/ai-config/skills/'>
          <div className='fc-page n9e'>
            <div className='bg-fc-100 rounded flex items-center justify-center h-[200px]'>
              <Spin spinning />
            </div>
          </div>
        </PageLayout>
      );
    }

    return (
      <>
        <PageLayout title={t('title')} doc='https://flashcat.cloud/docs/content/flashcat-monitor/nightingale-v9/usage/ai-config/skills/'>
          <div className='n9e'>
            <div className='bg-fc-100 rounded flex items-center justify-center'>
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  <div>
                    <div>{t('common:nodata')}</div>
                    <div>{t('help')}</div>
                  </div>
                }
              >
                <Dropdown
                  overlay={
                    <Menu>
                      <Menu.Item
                        key='manual'
                        onClick={() => {
                          setAddModalState({ visible: true });
                        }}
                      >
                        {t('write_skill')}
                      </Menu.Item>
                      <Menu.Item
                        key='upload'
                        onClick={() => {
                          setUploadModalVisible(true);
                        }}
                      >
                        <span>{t('upload_skill')}</span>
                      </Menu.Item>
                      <Menu.Item
                        key='git'
                        onClick={() => {
                          setGitInstallVisible(true);
                        }}
                      >
                        <span>{t('git.install_entry')}</span>
                      </Menu.Item>
                    </Menu>
                  }
                >
                  <Button type='primary'>{t('create')}</Button>
                </Dropdown>
              </Empty>
            </div>
          </div>
        </PageLayout>
        <AddModal
          visible={addModalState.visible}
          onOk={() => {
            setAddModalState({ visible: false });
            run();
          }}
          onCancel={() => {
            setAddModalState({ visible: false });
          }}
        />
        <UploadSkillModal
          title={t('upload_skill')}
          visible={uploadModalVisible}
          onCancel={() => {
            setUploadModalVisible(false);
          }}
          onSubmit={handleImport}
        />
        <GitInstallModal
          visible={gitInstallVisible}
          onCancel={() => {
            setGitInstallVisible(false);
          }}
          onOk={() => {
            setGitInstallVisible(false);
            run();
          }}
        />
      </>
    );
  }

  return (
    <>
      <PageLayout title={t('title')} doc='https://flashcat.cloud/docs/content/flashcat-monitor/nightingale-v9/usage/ai-config/skills/'>
        <div className='n9e h-full overflow-hidden children:h-full mr-0'>
          <Spin spinning={loading}>
            <div className='flex flex-col h-full gap-4'>
              <Alert message={t('help')} type='info' showIcon />
              <div className='flex min-h-0 h-full overflow-hidden'>
                <SkillSidebar
                  searchValue={searchValue}
                  onSearchChange={setSearchValue}
                  treeData={filteredTree}
                  selectedNodeKey={selectedNodeKey}
                  expandedKeys={expandedKeys}
                  onSelectNode={handleSelectNode}
                  onExpand={handleExpand}
                  onCreate={() => {
                    setAddModalState({ visible: true });
                  }}
                  onImport={handleImport}
                  onGitInstall={() => {
                    setGitInstallVisible(true);
                  }}
                />
                <div className='w-full min-w-0'>
                  {!selectedNode || !selectedSkillData ? (
                    <div className='h-full flex items-center justify-center bg-fc-100 rounded'>
                      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('common:nodata')} />
                    </div>
                  ) : selectedNode.nodeType === 'skill' ? (
                    <SkillDetailPanel
                      item={selectedSkillData}
                      onToggleEnabled={() => {
                        handleToggleEnabled(selectedSkillData);
                      }}
                      onImport={(file, auth) => {
                        handleUpdateImport(selectedSkillData.id, file, auth);
                      }}
                      onDelete={() => {
                        handleDeleteSkill(selectedSkillData.id);
                      }}
                      onGitUpdate={() => {
                        setGitUpdateState({ visible: true, id: selectedSkillData.id });
                      }}
                      onGitReplaceConfig={() => {
                        setGitReplaceState({ visible: true, id: selectedSkillData.id });
                      }}
                      onBuiltinGitUpdate={() => {
                        handleBuiltinGitUpdate(selectedSkillData.id);
                      }}
                      builtinGitUpdating={builtinGitUpdating}
                    />
                  ) : (
                    <DocumentPreviewPanel
                      title={selectedNode.file?.name || selectedNode.title}
                      content={fileContent?.content}
                      loading={fileLoading}
                      isMarkdown={isMarkdownFile(selectedNode.file?.name || '')}
                      previewMode={mdFormat}
                      onPreviewModeChange={setMdFormat}
                      extra={
                        selectedSkillData.builtin !== true && selectedNode.nodeType === 'resource-file' && selectedNode.file ? (
                          <Popconfirm
                            title={t('common:confirm.delete')}
                            onConfirm={() => {
                              if (selectedNode.file) {
                                handleDeleteResource(selectedNode.skillId, selectedNode.file.id);
                              }
                            }}
                          >
                            <Button size='small' icon={<DeleteOutlined />} />
                          </Popconfirm>
                        ) : undefined
                      }
                    />
                  )}
                </div>
              </div>
            </div>
          </Spin>
        </div>
      </PageLayout>
      <AddModal
        visible={addModalState.visible}
        onOk={() => {
          setAddModalState({ visible: false });
          run();
        }}
        onCancel={() => {
          setAddModalState({ visible: false });
        }}
      />
      <GitInstallModal
        visible={gitInstallVisible}
        onCancel={() => {
          setGitInstallVisible(false);
        }}
        onOk={() => {
          setGitInstallVisible(false);
          run();
        }}
      />
      <GitReplaceConfigModal
        visible={gitReplaceState.visible}
        id={gitReplaceState.id}
        gitInfo={gitReplaceState.id ? _.find(data, { id: gitReplaceState.id })?.git_info : undefined}
        defaultAuth={gitReplaceDefaultAuth}
        onCancel={() => {
          setGitReplaceState({ visible: false });
        }}
        onOk={() => {
          const currentId = gitReplaceState.id;
          setGitReplaceState({ visible: false });
          if (currentId) {
            refreshSkill(currentId);
          }
        }}
      />
      <GitUpdateModal
        visible={gitUpdateState.visible}
        id={gitUpdateState.id}
        gitInfo={gitUpdateState.id ? _.find(data, { id: gitUpdateState.id })?.git_info : undefined}
        defaultAuth={gitUpdateDefaultAuth}
        onCancel={() => {
          setGitUpdateState({ visible: false });
        }}
        onOk={() => {
          const currentId = gitUpdateState.id;
          setGitUpdateState({ visible: false });
          if (currentId) {
            refreshSkill(currentId);
          }
        }}
      />
    </>
  );
}
