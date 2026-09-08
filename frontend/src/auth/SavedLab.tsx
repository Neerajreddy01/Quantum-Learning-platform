import { useEffect, useState } from 'react';
import CircuitLab from '../lab/CircuitLab';
import { Link } from '../app/navigation';
import { RequireAccount } from './AuthPages';
import { useAuth } from './AuthProvider';
import { accountRequest, savedCircuit, validId, type SavedCircuit } from './api';

function SavedContent({ id, userId, exploring }: { id: string; userId: string; exploring: boolean }) {
  const auth = useAuth();
  const [row, setRow] = useState<SavedCircuit | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const active = new AbortController(); setRow(null); setError('');
    void (async () => {
      if (!validId(id)) throw new Error('Invalid saved circuit ID.');
      const result = savedCircuit(await accountRequest(`/circuits/${id}`, await auth.token(userId), active.signal), userId);
      if (result.id !== id) throw new Error('The response did not match this saved circuit.');
      if (!active.signal.aborted) setRow(result);
    })().catch(cause => { if (!active.signal.aborted) setError(cause instanceof Error ? cause.message : 'Saved circuit unavailable.'); });
    return () => active.abort();
  }, [id, userId, revision]);
  if (!row) return <main className="q-page"><h1>Open saved circuit</h1>{error ? <p role="alert">{error} <button onClick={() => setRevision(v => v + 1)}>Retry loading</button></p> : <p role="status">Loading your circuit…</p>}<p>Your free Lab draft is unchanged.</p><Link href="/account">Back to account</Link></main>;
  return <CircuitLab key={`${userId}:${row.id}:${row.version}`} saved={row} initialExploring={exploring} />;
}
export default function SavedLab({ id, exploring }: { id: string; exploring: boolean }) {
  const auth = useAuth();
  return <RequireAccount>{auth.session && <SavedContent key={`${auth.session.user.id}:${id}`} id={id} userId={auth.session.user.id} exploring={exploring} />}</RequireAccount>;
}
