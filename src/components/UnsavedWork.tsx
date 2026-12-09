import { createContext, useCallback, useContext, useEffect, useId, useReducer, useRef, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router-dom';
import { Button, ErrorMessage, Modal } from './ui';

type Editor = { dirty: boolean; busy?: boolean; save?: () => Promise<void> };
type Registry = Map<string, { current: Editor }>;
const Context = createContext<((id: string, editor: { current: Editor }) => () => void) | null>(null);
let permitted = false;
let activeEditors: Registry | null = null;
export function hasUnsavedChanges() { return !!activeEditors && [...activeEditors.values()].some(editor => editor.current.dirty || editor.current.busy); }
/** Use only after a confirmed discard or a successful save. */
export function leaveAfterSave(action: () => void) {
  permitted = true;
  try { action(); } finally { queueMicrotask(() => { permitted = false; }); }
}
export function useUnsavedWork(editor: Editor) {
  const register = useContext(Context), id = useId(), ref = useRef(editor);
  ref.current = editor;
  useEffect(() => register?.(id, ref), [id, register, editor.dirty, editor.busy]);
}
export function UnsavedWorkProvider({ children }: { children: ReactNode }) {
  const editors = useRef<Registry>(new Map());
  useEffect(() => { activeEditors = editors.current; return () => { activeEditors = null; }; }, []);
  const [, refresh] = useReducer(value => value + 1, 0);
  const [error, setError] = useState(''), [saving, setSaving] = useState(false);
  const register = useCallback((id: string, editor: { current: Editor }) => { editors.current.set(id, editor); refresh(); return () => { editors.current.delete(id); refresh(); }; }, []);
  const blocker = useBlocker(() => !permitted && [...editors.current.values()].some(e => e.current.dirty || e.current.busy));
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => { if (!permitted && [...editors.current.values()].some(e => e.current.dirty || e.current.busy)) { event.preventDefault(); event.returnValue = ''; } };
    // An explicit shop-opening reset retires every editor from the old dataset.
    const restarted = () => editors.current.clear();
    window.addEventListener('patel:workspace-restarted', restarted);
    window.addEventListener('beforeunload', unload); return () => { window.removeEventListener('beforeunload', unload); window.removeEventListener('patel:workspace-restarted', restarted); };
  }, []);
  const pending = [...editors.current.values()].some(e => e.current.busy);
  const dirty = [...editors.current.values()].filter(e => e.current.dirty);
  const save = dirty.length === 1 ? dirty[0].current.save : undefined;
  return <Context.Provider value={register}>{children}{blocker.state === 'blocked' && <Modal title="Unsaved changes" onClose={() => { if (!saving && !pending) { setError(''); blocker.reset(); } }} busy={saving || pending}><p>Your changes have not been saved. Stay here to continue, or discard them before leaving.</p><ErrorMessage message={error} /><div className="form-actions"><Button variant="secondary" disabled={saving || pending} onClick={() => { setError(''); blocker.reset(); }}>Stay</Button><Button variant="danger" disabled={saving || pending} onClick={() => blocker.proceed()}>Discard and leave</Button>{save && <Button disabled={saving || pending} onClick={async () => { setSaving(true); setError(''); try { await save(); blocker.proceed(); } catch (e) { setError(e instanceof Error ? e.message : 'Save failed. Your work is still here.'); } finally { setSaving(false); } }}>Save draft and leave</Button>}</div></Modal>}</Context.Provider>;
}
