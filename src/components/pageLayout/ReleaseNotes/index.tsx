import React, { useContext, useEffect, useState } from 'react';
import { Button, Popover } from 'antd';
import { HistoryOutlined, LeftOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import gfm from 'remark-gfm';
import classNames from 'classnames';

import { CommonStateContext } from '@/App';
import '@/components/Markdown/typora-theme-lark.less';

import { addMarks, getMarks, loadReleaseNotes, ReleaseNote, ReleaseNotesData } from './storage';
import './index.less';

/** In-app release notes: unread badge, list and details, behaving like the Headway widget it replaced. */
export default function ReleaseNotes() {
  const { t, i18n } = useTranslation('pageLayout');
  const { versions } = useContext(CommonStateContext);
  const [data, setData] = useState<ReleaseNotesData>();
  const [seen, setSeen] = useState<string[]>([]);
  const [read, setRead] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<ReleaseNote>();
  const entries = data?.entries ?? [];
  const unseenCount = entries.filter((entry) => !seen.includes(entry.id)).length;

  useEffect(() => {
    let ignore = false;
    loadReleaseNotes(i18n.language, versions.version).then((res) => {
      if (ignore) return;
      setData(res);
      setSeen(getMarks('seen', res?.entries ?? []));
      setRead(getMarks('read', res?.entries ?? []));
      setCurrent(undefined);
    });
    return () => {
      ignore = true;
    };
  }, [i18n.language]);

  const handleOpenChange = (visible: boolean) => {
    // Nothing loaded, for example without internet access: the button does nothing.
    if (!entries.length) return;
    setOpen(visible);
    if (visible) {
      setCurrent(undefined);
      setSeen(
        addMarks(
          'seen',
          entries,
          entries.map((entry) => entry.id),
        ),
      );
    }
  };

  const showDetail = (entry: ReleaseNote) => {
    setCurrent(entry);
    setRead(addMarks('read', entries, [entry.id]));
  };

  return (
    <Popover
      trigger='click'
      placement='bottom'
      visible={open}
      onVisibleChange={handleOpenChange}
      overlayClassName='n9e-release-notes-overlay'
      content={
        current ? (
          <div className='n9e-release-notes'>
            <div className='n9e-release-notes-header'>
              <Button
                className='n9e-release-notes-back'
                type='text'
                size='small'
                icon={<LeftOutlined />}
                aria-label={t('release_notes.back')}
                onClick={() => setCurrent(undefined)}
              />
              {current.title}
            </div>
            <div className='n9e-release-notes-body n9e-release-notes-detail'>
              <div className='typora-theme-lark'>
                {/* Not components/Markdown: it renders raw HTML, which must stay off for content from another server. */}
                <ReactMarkdown
                  remarkPlugins={[gfm]}
                  components={{
                    a: ({ href, children }) => (
                      <a href={href} target='_blank' rel='noopener noreferrer'>
                        {children}
                      </a>
                    ),
                  }}
                >
                  {current.content}
                </ReactMarkdown>
              </div>
              {!current.content.includes(current.url) && (
                <a href={current.url} target='_blank' rel='noopener noreferrer'>
                  {t('release_notes.view_full')}
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className='n9e-release-notes'>
            <div className='n9e-release-notes-header'>{t('release_notes.title')}</div>
            <div className='n9e-release-notes-body'>
              {entries.map((entry) => (
                <button
                  key={entry.id}
                  type='button'
                  className={classNames('n9e-release-notes-item', { 'n9e-release-notes-item-unread': !read.includes(entry.id) })}
                  onClick={() => showDetail(entry)}
                >
                  {entry.category && (
                    <span className={`n9e-release-notes-category n9e-release-notes-category-${entry.category}`}>{t(`release_notes.category.${entry.category}`)}</span>
                  )}
                  <strong>{entry.title}</strong>
                  {entry.summary}
                </button>
              ))}
            </div>
            <div className='n9e-release-notes-footer'>
              <a href={data?.changelog_url} target='_blank' rel='noopener noreferrer'>
                {t('release_notes.view_all')}
              </a>
            </div>
          </div>
        )
      }
    >
      <span className='relative inline-flex'>
        <Button size='small' type='text' icon={<HistoryOutlined />} aria-label={t('release_notes.title')} />
        {entries.length > 0 && <span className={classNames('n9e-release-notes-badge', { 'n9e-release-notes-badge-seen': !unseenCount })}>{unseenCount || null}</span>}
      </span>
    </Popover>
  );
}
