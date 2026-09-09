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
  return <main className="q-page account-panel"><header className="account-heading"><div><p className="q-eyebrow">YOUR PERSONAL CORNER OF QUANTUM</p><h1>Your account</h1><p className="account-email">{auth.session?.user.email}</p><p>Saved work belongs to this account. Guest drafts and lesson activity in this tab are kept separately.</p></div>
    <button className="q-button q-button-secondary" disabled={busy} onClick={() => void logout()}>Log out</button></header>
    {!auth.storageConfigured && <p role="status">Authentication is available, but account storage still needs server configuration.</p>}
    {error && <p role="alert">{error} <button onClick={() => setRevision(v => v + 1)}>Reload account</button></p>}{notice && <p role="status">{notice}</p>}
    <div className="account-grid">{profile && <section className="account-profile" aria-label="Profile"><span className="account-avatar" aria-hidden="true">{profile.displayName.trim().slice(0, 1).toUpperCase() || 'Q'}</span><h2>Profile</h2><p>A name to make this workspace yours.</p><form onSubmit={event => { event.preventDefault(); void updateProfile(); }}><label>Display name<input autoComplete="nickname" maxLength={80} value={name} onChange={event => setName(event.target.value)} aria-describedby="profile-help" /></label><small id="profile-help">Up to 80 characters. You can change this anytime.</small><button className="q-button q-button-primary" disabled={busy}>{busy ? 'Please wait…' : 'Save profile'}</button></form></section>}
    <section className="account-circuits" aria-label="Saved circuits"><div className="q-section-heading"><div><p className="q-eyebrow">YOUR EXPERIMENT LIBRARY</p><h2>Saved circuits</h2></div><Link className="q-text-link" href="/lab">Build a circuit in the Lab →</Link></div>
      {!circuits && !error && <p role="status">Loading saved circuits…</p>}
      {circuits?.length === 0 && <div className="account-empty"><span aria-hidden="true">|ψ⟩</span><h3>{offset === 0 ? 'Make something worth revisiting.' : 'You’ve reached the end of this page.'}</h3><p>No saved circuits on this page.</p><p>Save from the Lab to keep a named experiment here. Your free draft stays separate.</p></div>}
      <ul className="account-library">{circuits?.map(row => <li key={row.id}><div className="account-circuit-heading"><h3>{row.title}</h3><span className="q-badge q-badge-neutral">Version {row.version}</span></div>{row.description && <p>{row.description}</p>}<p>{row.circuitData.numQubits} qubits · {row.circuitData.gates.length} gates · {row.circuitData.backend === 'qiskit' ? 'Qiskit Aer' : 'PennyLane'}</p>
        <div className="account-actions"><Link className="q-button q-button-secondary" href={`/lab?saved=${row.id}`}>Open circuit</Link><time dateTime={row.updatedAt}>Updated {new Date(row.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</time><button className="account-delete" disabled={busy} onClick={() => setDeleting(row)} aria-label={`Delete ${row.title}`}>Delete</button></div>
      </li>)}</ul>
      <div className="account-actions"><button disabled={offset === 0 || busy} onClick={() => setOffset(v => v - 20)}>Previous page</button><span>Page {offset / 20 + 1}</span><button disabled={!circuits || circuits.length < 20 || offset >= 80 || busy} onClick={() => setOffset(v => v + 20)}>Next page</button></div>
      {deleting && <section role="alert" aria-label="Confirm circuit deletion"><p>Permanently delete “{deleting.title}”? This cannot be undone in your account. Other drafts are not affected.</p><div className="account-actions"><button disabled={busy} onClick={() => void remove()}>Confirm delete</button><button disabled={busy} onClick={() => setDeleting(null)}>Keep circuit</button></div></section>}
    </section></div><AccountProgressPanel /></main>;
}
export default function AccountPage() {
  const auth = useAuth();
  return <RequireAccount>{auth.session && <AccountContent key={auth.session.user.id} userId={auth.session.user.id} />}</RequireAccount>;
}
