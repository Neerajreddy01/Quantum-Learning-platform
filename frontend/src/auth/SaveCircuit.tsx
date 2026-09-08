import { useEffect, useRef, useState } from 'react';
import type { SimulationRequest } from '../api/types';
import { Link } from '../app/navigation';
import { circuitKey } from '../lab/useCircuitEditor';
import { useAuth } from './AuthProvider';
import { accountRequest, savedCircuit, type SavedCircuit } from './api';

function SaveForm({ request, source, userId, blocked }: { request: SimulationRequest; source?: SavedCircuit; userId: string; blocked: boolean }) {
  const auth = useAuth();
  const [record, setRecord] = useState(source);
  const [title, setTitle] = useState(source?.title ?? 'My quantum circuit');
  const [description, setDescription] = useState(source?.description ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const active = useRef<AbortController | null>(null);
  const attempt = useRef<{ body: string; id: string } | null>(null);
  const current = useRef(circuitKey(request)); current.current = circuitKey(request);
  useEffect(() => () => { active.current?.abort(); }, []);
  async function save(asCopy = false) {
    if (pending || blocked || !title.trim()) return;
    const controller = new AbortController(); active.current = controller;
    const snapshot = structuredClone(request);
    const body = { title: title.trim(), description, circuitData: snapshot };
    const updating = !!record && !asCopy;
    const serialized = JSON.stringify(body);
    if (!attempt.current || attempt.current.body !== serialized) attempt.current = { body: serialized, id: crypto.randomUUID() };
    setPending(true); setError(''); setNotice('');
    try {
      const token = await auth.token(userId);
      const result = savedCircuit(await accountRequest(updating ? `/circuits/${record!.id}` : '/circuits', token, controller.signal,
        updating ? 'PATCH' : 'POST', updating ? { ...body, version: record!.version } : { ...body, id: attempt.current.id }), userId);
      if (controller.signal.aborted) return;
      if (circuitKey(result.circuitData) !== circuitKey(snapshot)) throw new Error('Saved response did not match the submitted circuit. Check your library.');
      setRecord(result); attempt.current = null;
      setNotice(current.current === circuitKey(snapshot) ? `Saved “${result.title}” to your account (version ${result.version}).` : 'Saved the submitted snapshot. Your newer edits remain unsaved.');
    } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Save failed. Your circuit is safe.'); }
    finally { if (!controller.signal.aborted) setPending(false); }
  }
  return <details className="account-save"><summary>{record ? 'Save circuit changes' : 'Save circuit to account'}</summary>
    <p>Saves canonical circuit gates and simulator settings, not simulation results. Only an explicit save changes your account.</p>
    <form onSubmit={event => { event.preventDefault(); void save(); }}>
      <label>Circuit title<input required maxLength={120} value={title} disabled={pending} onChange={event => setTitle(event.target.value)} /></label>
      <label>Description<textarea maxLength={2000} value={description} disabled={pending} onChange={event => setDescription(event.target.value)} /></label>
      <div className="account-actions"><button className="q-button q-button-primary" disabled={pending || blocked || !auth.storageConfigured}>{pending ? 'Saving…' : record ? 'Update saved circuit' : 'Save circuit'}</button>
        {record && <button type="button" className="q-button q-button-secondary" disabled={pending || blocked || !title.trim()} onClick={() => void save(true)}>Save as new copy</button>}<Link href="/account">Saved circuits</Link></div>
    </form>{!auth.storageConfigured && <p>Account storage is not configured yet.</p>}{error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
  </details>;
}
export default function SaveCircuit({ request, source, blocked }: { request: SimulationRequest; source?: SavedCircuit; blocked: boolean }) {
  const auth = useAuth();
  return auth.session ? <SaveForm key={auth.session.user.id} request={request} source={source?.userId === auth.session.user.id ? source : undefined} userId={auth.session.user.id} blocked={blocked} />
    : <div className="account-save"><Link href="/login">Log in to save this circuit</Link><span> · Your guest draft stays in this tab.</span></div>;
}
