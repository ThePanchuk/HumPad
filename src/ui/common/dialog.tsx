import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';

// Eigene Rückfragen statt window.confirm/alert – die sind in eingebetteten Seiten
// (z. B. als claude.ai-Artefakt) gesperrt und liefern sofort „Abbrechen“.

interface DialogRequest {
  message: string;
  ok: string;
  cancel: string | null;
  danger: boolean;
  resolve(ok: boolean): void;
}

export const dialogStore = createStore<{ current: DialogRequest | null }>()(() => ({ current: null }));

export function askConfirm(message: string, ok = 'OK', opts: { danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    dialogStore.getState().current?.resolve(false);
    dialogStore.setState({ current: { message, ok, cancel: 'Abbrechen', danger: !!opts.danger, resolve } });
  });
}

export function showMessage(message: string): Promise<void> {
  return new Promise((resolve) => {
    dialogStore.getState().current?.resolve(false);
    dialogStore.setState({ current: { message, ok: 'OK', cancel: null, danger: false, resolve: () => resolve() } });
  });
}

function close(ok: boolean) {
  const cur = dialogStore.getState().current;
  dialogStore.setState({ current: null });
  cur?.resolve(ok);
}

export function DialogHost() {
  const current = useStore(dialogStore, (s) => s.current);
  const okRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!current) return;
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close(false);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        close(true);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [current]);

  if (!current) return null;
  return (
    <div className="dialog-backdrop" onClick={() => close(false)}>
      <div className="dialog" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <p>{current.message}</p>
        <div className="dialog-btns">
          {current.cancel && (
            <button className="btn" onClick={() => close(false)}>
              {current.cancel}
            </button>
          )}
          <button ref={okRef} className={`btn ${current.danger ? 'danger' : 'primary'}`} onClick={() => close(true)}>
            {current.ok}
          </button>
        </div>
      </div>
    </div>
  );
}
