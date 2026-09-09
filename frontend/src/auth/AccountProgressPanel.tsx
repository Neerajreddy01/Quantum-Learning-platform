import { useEffect, useRef, useState } from 'react';
import { Link } from '../app/navigation';
import { useCurriculumProgress } from '../app/curriculum';
import { useChallengeProgress } from '../challenges/progress';
import { validGrade } from '../challenges/api';
import { useAuth } from './AuthProvider';
import { accountRequest, type AccountProgress } from './api';

function ProgressContent({ userId }: { userId: string }) {
  const auth = useAuth();
  const lessons = useCurriculumProgress();
  const challenges = useChallengeProgress();
  const [result, setResult] = useState<AccountProgress | null>(null);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => { const controller = new AbortController(); lifetime.current = controller; return () => controller.abort(); }, []);
  useEffect(() => {
    const controller = new AbortController(); setLoadError('');
    void (async () => {
      const data = await accountRequest('/progress', await auth.token(userId), controller.signal) as AccountProgress;
      if (!Array.isArray(data.lessons) || !Array.isArray(data.attempts)
        || data.attempts.some(a => !Number.isInteger(a.score) || a.score < 0 || a.score > 100 || typeof a.challengeId !== 'string')
        || data.lessons.some(l => typeof l.lessonId !== 'string' || l.source !== 'self-reported-lesson-completion')) throw new Error('Account progress response could not be validated.');
      if (!controller.signal.aborted) setResult(data);
    })().catch(cause => { if (!controller.signal.aborted) setLoadError(cause instanceof Error ? cause.message : 'Unable to load account progress.'); });
    return () => controller.abort();
  }, [userId, revision]);
  const completed = lessons.filter(l => l.complete);
  const grades = [...new Map(Object.values(challenges).flatMap(c => [c.best, c.last]).filter(g => !!g).map(g => [g.submissionId, g])).values()];
  async function save() {
    const active = lifetime.current!;
    if (pending) return; setPending(true); setError(''); setNotice('');
    let saved = 0;
    try {
      const token = await auth.token(userId);
      for (const lesson of completed) {
        await accountRequest('/progress/lessons', token, active.signal, 'POST', { lessonId: lesson.id }); saved += 1;
      }
      for (const grade of grades) {
        const data = await accountRequest('/progress/challenges', token, active.signal, 'POST', { challengeId: grade.challengeId, submissionId: grade.submissionId, circuit: grade.circuit });
        if (!validGrade(data, grade.challengeId, grade.circuit, grade.submissionId)) throw new Error('Regraded evidence could not be validated. Reload account progress.');
        saved += 1;
      }
      if (!active.signal.aborted) setNotice(`Saved ${saved} record${saved === 1 ? '' : 's'} (existing records kept; duplicate attempts counted once).`);
    } catch (cause) { if (!active.signal.aborted) setError(`${saved} records acknowledged before stopping. ${cause instanceof Error ? cause.message : 'Save failed.'} Retry safely; duplicates do not overwrite account data.`); }
    finally { if (!active.signal.aborted) { setPending(false); setRevision(v => v + 1); } }
  }
  const best = new Map<string, number>();
  for (const attempt of result?.attempts ?? []) best.set(attempt.challengeId, Math.max(best.get(attempt.challengeId) ?? 0, attempt.score));
  return <section className="account-record" aria-label="Account learning record"><p className="q-eyebrow">SAVED WITH YOUR PERMISSION</p><h2>Account learning record</h2>
    <p>Saving adds completed lessons and the best/latest verified challenge snapshots from this tab to <strong>{auth.session?.user.email}</strong>. Existing account records are never replaced. Nothing is imported automatically.</p>
    <p>{completed.length} completed lessons and {grades.length} challenge snapshots available in this tab. Lesson completions are self-reported; challenge scores are recomputed by the server.</p>
    <button className="q-button q-button-secondary" disabled={pending || !auth.storageConfigured || (!completed.length && !grades.length)} onClick={() => void save()}>{pending ? 'Saving learning record…' : 'Add this tab’s progress to account'}</button>
    {(error || loadError) && <p role="alert">{error || loadError}</p>}{notice && <p role="status">{notice}</p>}
    <button className="q-button q-button-secondary" disabled={pending} onClick={() => setRevision(v => v + 1)}>Refresh account progress</button>
    {result ? <><p>{result.lessons.length} saved lesson completions · {result.attempts.length} saved challenge attempts</p>
      <ul>{result.lessons.map(l => <li key={l.lessonId}>{lessons.find(item => item.id === l.lessonId)?.title ?? l.lessonId} — completed (self-reported)</li>)}
        {[...best].map(([id, score]) => <li key={id}>{id} — best server-graded score {score}/100</li>)}</ul></> : !error && <p role="status">Loading account learning record…</p>}
    <p className="q-muted">This is a saved summary, not a replacement for your session’s lesson evidence or unfinished activities. Up to 100 immutable challenge attempts per account.</p>
  </section>;
}
export default function AccountProgressPanel() {
  const auth = useAuth();
  return auth.session ? <ProgressContent key={auth.session.user.id} userId={auth.session.user.id} />
    : <section className="account-record"><p className="q-eyebrow">YOUR DISCOVERIES, KEPT TOGETHER</p><h2>Keep a learning record</h2><p>Your current progress is local to this tab. <Link href="/login">Log in</Link> to explicitly save completed lessons and verified challenge attempts.</p></section>;
}
