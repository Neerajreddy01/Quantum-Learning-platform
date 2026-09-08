import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, navigate } from '../app/navigation';
import { useAuth } from './AuthProvider';
import './account.css';

export function RequireAccount({ children }: { children: ReactNode }) {
  const auth = useAuth();
  if (auth.loading) return <main className="q-page"><p role="status">Restoring account session…</p></main>;
  if (!auth.session) return <main className="q-page account-panel"><h1>Sign in to save your work</h1><p>Lessons, Circuit Lab and algorithms stay open to guests. An account is only needed for personal saved data.</p>
    {auth.error && <p role="alert">{auth.error}</p>}<Link className="q-button q-button-primary" href="/login">Log in</Link> <Link href="/signup">Create account</Link><p><Link href="/lab">Continue as guest</Link></p></main>;
  return children;
}

export default function AuthPage({ signup = false }: { signup?: boolean }) {
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function submit() {
    if (!auth.client || pending) return;
    setPending(true); setMessage(''); setError('');
    try {
      const result = signup ? await auth.client.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin + '/account' } })
        : await auth.client.signInWithPassword({ email: email.trim(), password });
      if (!mounted.current) return;
      setPassword('');
      if (result.error) {
        setError(result.error.status === 429 ? 'Too many attempts. Please wait before trying again.' : signup
          ? 'Unable to create the account. Check the email and password requirements, or try logging in.'
          : 'Unable to log in. Check your email, password and email confirmation, then retry.');
      } else if (result.data.session) navigate('/account');
      else setMessage('Check your email for a confirmation link. If this address already has an account, log in instead. Open the link in this browser to finish signing up.');
    } catch { if (mounted.current) setError('Authentication service unavailable. Please retry.'); }
    finally { if (mounted.current) setPending(false); }
  }
  return <main className="q-page account-panel"><h1>{signup ? 'Create your account' : 'Log in'}</h1><p>Save circuits and a learning record. Exploring quantum is always open to guests.</p>
    {auth.session ? <p>You are signed in. <Link href="/account">Open your account</Link></p> : <>
      {!auth.client && !auth.loading && <p role="status">{auth.error ?? 'Accounts are not configured on this server yet. Guest exploration is available.'}</p>}
      <form onSubmit={event => { event.preventDefault(); void submit(); }}>
        <label>Email<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" autoComplete={signup ? 'new-password' : 'current-password'} required minLength={signup ? 12 : 1} maxLength={128} value={password} onChange={e => setPassword(e.target.value)} /></label>
        {signup && <p className="q-muted">Use at least 12 characters. Confirm your email before signing in.</p>}
        <button className="q-button q-button-primary" disabled={pending || auth.loading || !auth.client}>{pending ? 'Please wait…' : signup ? 'Sign up' : 'Log in'}</button>
      </form>{error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
      <p><Link href={signup ? '/login' : '/signup'}>{signup ? 'Already registered? Log in' : 'New here? Create an account'}</Link></p>
    </>}<Link href="/lab">Continue as guest →</Link>
  </main>;
}
