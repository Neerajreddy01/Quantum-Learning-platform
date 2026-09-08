import { useEffect, useRef, useState } from 'react';
import { Link, navigate } from '../app/navigation';
import { RequireAccount } from './AuthPages';
import { useAuth } from './AuthProvider';
import { accountRequest, savedCircuit, type Profile, type SavedCircuit } from './api';
import AccountProgressPanel from './AccountProgressPanel';

function AccountContent({ userId }: { userId: string }) {
  const auth = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [circuits, setCircuits] = useState<SavedCircuit[] | null>(null);
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<SavedCircuit | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => { const controller = new AbortController(); lifetime.current = controller; return () => controller.abort(); }, []);
  useEffect(() => {
    const active = new AbortController(); setError(''); setCircuits(null);
    void (async () => {
      const token = await auth.token(userId);
      const [p, records] = await Promise.all([accountRequest('/profile', token, active.signal), accountRequest(`/circuits?offset=${offset}`, token, active.signal)]);
      if (active.signal.aborted) return;
      const details = p as Profile;
      if (details.id !== userId || typeof details.displayName !== 'string' || !Array.isArray(records)) throw new Error('Account response could not be validated.');
      setProfile(details); setName(details.displayName); setCircuits(records.map(record => savedCircuit(record, userId)));
    })().catch(cause => { if (!active.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load account.'); });
    return () => active.abort();
  }, [userId, offset, revision]);
  async function updateProfile() {
    const controller = lifetime.current!;
    if (busy) return; setBusy(true); setError(''); setNotice('');
    try {
      const result = await accountRequest('/profile', await auth.token(userId), controller.signal, 'PATCH', { displayName: name }) as Profile;
      if (controller.signal.aborted) return;
      if (result.id !== userId) throw new Error('Profile response belongs to a different account.');
      setProfile(result); setNotice('Profile saved.');
    } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Profile could not be saved.'); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  async function remove() {
    const controller = lifetime.current!;
    if (!deleting || busy) return; setBusy(true); setError(''); setNotice('');
    try {
      await accountRequest(`/circuits/${deleting.id}?version=${deleting.version}`, await auth.token(userId), controller.signal, 'DELETE');
      if (controller.signal.aborted) return;
      setDeleting(null); setRevision(v => v + 1); setNotice('Saved circuit permanently deleted. Other circuits and your free Lab draft are unchanged.');
    } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Delete failed.'); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  async function logout() {
    const controller = lifetime.current!;
    if (!auth.client || busy) return; setBusy(true); setError('');
    try {
      const { error: failure } = await auth.client.signOut({ scope: 'local' });
      if (failure) throw new Error('Logout could not be confirmed. Check your connection and retry.');
      navigate('/login');
    } catch (cause) { if (!controller.signal.aborted) { setError(cause instanceof Error ? cause.message : 'Logout failed.'); setBusy(false); } }
  }
  return <main className="q-page account-panel"><h1>Your account</h1><p>{auth.session?.user.email}</p>
    <p>Saved work belongs to this account. Guest drafts and lesson activity in this tab are kept separately.</p>
    <button className="q-button q-button-secondary" disabled={busy} onClick={() => void logout()}>Log out</button>
    {!auth.storageConfigured && <p role="status">Authentication is available, but account storage still needs server configuration.</p>}
    {error && <p role="alert">{error} <button onClick={() => setRevision(v => v + 1)}>Reload account</button></p>}{notice && <p role="status">{notice}</p>}
    {profile && <section aria-label="Profile"><h2>Profile</h2><form onSubmit={event => { event.preventDefault(); void updateProfile(); }}><label>Display name<input maxLength={80} value={name} onChange={event => setName(event.target.value)} /></label><button className="q-button q-button-secondary" disabled={busy}>Save profile</button></form></section>}
    <section aria-label="Saved circuits"><h2>Saved circuits</h2><Link href="/lab">Build a circuit in the Lab →</Link>
      {!circuits && !error && <p role="status">Loading saved circuits…</p>}
      {circuits?.length === 0 && <p>No saved circuits on this page.</p>}
      <ul className="account-library">{circuits?.map(row => <li key={row.id}><h3>{row.title}</h3><p>{row.description}</p><p>{row.circuitData.numQubits} qubits · {row.circuitData.gates.length} gates · {row.circuitData.backend === 'qiskit' ? 'Qiskit Aer' : 'PennyLane'} · Version {row.version}</p>
        <div className="account-actions"><Link href={`/lab?saved=${row.id}`}>Open circuit</Link><button disabled={busy} onClick={() => setDeleting(row)} aria-label={`Delete ${row.title}`}>Delete</button></div>
      </li>)}</ul>
      <div className="account-actions"><button disabled={offset === 0 || busy} onClick={() => setOffset(v => v - 20)}>Previous page</button><span>Page {offset / 20 + 1}</span><button disabled={!circuits || circuits.length < 20 || offset >= 80 || busy} onClick={() => setOffset(v => v + 20)}>Next page</button></div>
      {deleting && <section role="alert" aria-label="Confirm circuit deletion"><p>Permanently delete “{deleting.title}”? This cannot be undone in your account. Other drafts are not affected.</p><div className="account-actions"><button disabled={busy} onClick={() => void remove()}>Confirm delete</button><button disabled={busy} onClick={() => setDeleting(null)}>Keep circuit</button></div></section>}
    </section><AccountProgressPanel /></main>;
}
export default function AccountPage() {
  const auth = useAuth();
  return <RequireAccount>{auth.session && <AccountContent key={auth.session.user.id} userId={auth.session.user.id} />}</RequireAccount>;
}
