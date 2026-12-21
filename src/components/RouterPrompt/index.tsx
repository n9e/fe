import React, { useCallback, useEffect, useState, forwardRef, useImperativeHandle } from 'react';
import { useHistory } from 'react-router-dom';
import { Location } from 'history';
import { Modal } from 'antd';

interface Props {
  defaultPath?: string;
  /** Keep the tab, filters and list state when returning to an embedded view. */
  preserveLocation?: boolean;
  when: boolean;
  title?: string;
  onOK?: () => boolean | Promise<boolean>;
  onCancel?: () => boolean | Promise<boolean>;
  okText?: string;
  cancelText?: string;
  footer?: React.ReactNode;
  message?: React.ReactNode;
  validator?: (prompt: Location) => boolean; // 自定义校验器
}

export default forwardRef(function RouterPrompt(props: Props, ref) {
  const { defaultPath = '', when, onOK, onCancel, title = 'Unsaved changes', message = 'Are you sure want to leave this page ?', okText, cancelText, footer, validator } = props;
  const history = useHistory();
  const [showPrompt, setShowPrompt] = useState(false);
  const [currentPath, setCurrentPath] = useState<string | Location>(defaultPath);
  const replaceOnReturn = React.useRef(false);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (when) {
        event.preventDefault();
        event.returnValue = message; // 兼容旧版浏览器
      }
    };

    if (when) {
      history.block((prompt, action) => {
        if (validator && validator(prompt)) {
          return undefined;
        }
        // For browser back the URL has already changed while confirmation is pending.
        replaceOnReturn.current = !!props.preserveLocation && action === 'POP';
        setCurrentPath(props.preserveLocation ? prompt : prompt.pathname);
        setShowPrompt(true);
        return 'CUSTOM';
      });
    } else {
      history.block(() => {});
    }

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      history.block(() => {});
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [history, when, props.preserveLocation]);

  const redirect = useCallback(() => {
    history.block(() => {});
    if (replaceOnReturn.current) history.replace(currentPath);
    else history.push(currentPath);
  }, [currentPath, history]);

  const handleOK = useCallback(async () => {
    if (onOK) {
      const canRoute = await Promise.resolve(onOK());
      if (canRoute) {
        redirect();
      }
    } else {
      redirect();
    }
  }, [currentPath, history, onOK]);

  const handleCancel = useCallback(async () => {
    if (onCancel) {
      const canRoute = await Promise.resolve(onCancel());
      if (canRoute) {
        redirect();
      }
    }
    setShowPrompt(false);
  }, [currentPath, history, onCancel]);

  useImperativeHandle(
    ref,
    () => {
      return {
        redirect: redirect,
        hidePrompt: () => setShowPrompt(false),
        showPrompt: () => setShowPrompt(true),
      };
    },
    [currentPath],
  );

  return showPrompt ? (
    <Modal title={title} visible={showPrompt} onOk={handleOK} okText={okText} onCancel={handleCancel} cancelText={cancelText} closable={true} footer={footer}>
      {message}
    </Modal>
  ) : null;
});
