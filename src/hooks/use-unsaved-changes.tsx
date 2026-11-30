'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react';
import { ConfirmAlert } from '@/components/shared/confirm-alert';
import { Dialog } from '@/components/ui';
import { isSameTabNavigation } from '@/lib/navigation-link';

const UnsavedChangesContext = createContext<(() => () => void) | null>(null);

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const dirtyEditors = useRef(0);
  const replaying = useRef<HTMLAnchorElement | null>(null);
  const [pendingLink, setPendingLink] = useState<HTMLAnchorElement | null>(null);

  const warnOnUnload = useCallback((event: BeforeUnloadEvent) => {
    // Reloading or closing the tab would lose drafts held only in memory.
    if (!replaying.current) event.preventDefault();
  }, []);

  const register = useCallback(() => {
    dirtyEditors.current += 1;
    if (dirtyEditors.current === 1) window.addEventListener('beforeunload', warnOnUnload);
    return () => {
      dirtyEditors.current -= 1;
      if (dirtyEditors.current === 0) window.removeEventListener('beforeunload', warnOnUnload);
    };
  }, [warnOnUnload]);

  useEffect(() => {
    const navigate = (event: MouseEvent) => {
      if (!dirtyEditors.current) return;
      const anchor = event.target instanceof Element ? event.target.closest('a') : null;
      if (!anchor || anchor === replaying.current || !isSameTabNavigation(event, anchor)) return;
      event.preventDefault();
      event.stopPropagation();
      setPendingLink(anchor);
    };
    document.addEventListener('click', navigate, true);
    return () => document.removeEventListener('click', navigate, true);
  }, []);

  const cancel = () => setPendingLink(null);
  const proceed = () => {
    cancel();
    if (!pendingLink?.isConnected) return;
    // Replay the link so Next.js and any original click handlers still run.
    replaying.current = pendingLink;
    try {
      pendingLink.click();
    } finally {
      replaying.current = null;
    }
  };

  return (
    <UnsavedChangesContext.Provider value={register}>
      {children}
      <Dialog open={pendingLink !== null} title="Sair sem salvar?" onClose={cancel}>
        <ConfirmAlert
          message="Se você sair agora, poderá perder as alterações que ainda não salvou."
          cancelLabel="Continuar editando"
          confirmLabel="Sair sem salvar"
          onCancel={cancel}
          onConfirm={proceed}
        />
      </Dialog>
    </UnsavedChangesContext.Provider>
  );
}

export function useUnsavedChanges(dirty: boolean) {
  const register = useContext(UnsavedChangesContext);
  useEffect(() => {
    if (dirty) return register?.();
  }, [dirty, register]);
}
