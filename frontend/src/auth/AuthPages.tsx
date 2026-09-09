import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, navigate } from '../app/navigation';
import { useAuth } from './AuthProvider';
import Brand from '../public/Brand';
import { Icon } from '../app/ui';
import { useEntrance } from '../app/useEntrance';
import SoftSurface from '../public/SoftSurface';
import '../public/public.css';
import './auth-pages.css';
import './account.css';

export function RequireAccount({ children }: { children: ReactNode }) {
  const auth = useAuth();
  if (auth.loading) return <main className="q-page"><p role="status">Restoring account session…</p></main>;
  if (!auth.session) return <main className="q-page account-panel account-guest"><span className="account-guest-mark" aria-hidden="true">|ψ⟩</span><p className="q-eyebrow">A PLACE FOR THE IDEAS YOU KEEP</p><h1>Sign in to save your work</h1><p>Lessons, Circuit Lab and algorithms stay open to guests. An account is only needed for personal saved data.</p>
    {auth.error && <p role="alert">{auth.error}</p>}<div className="account-actions"><Link className="q-button q-button-primary" href="/login">Log in</Link><Link className="q-button q-button-secondary" href="/signup">Create account</Link></div><p><Link className="q-text-link" href="/lab">Continue as guest</Link></p></main>;
  return children;
}

export default function AuthPage({ signup = false }: { signup?: boolean }) {
  const auth = useAuth();
  const formEntrance = useEntrance<HTMLElement>(signup ? 'signup' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { document.title = `${signup ? 'Create your account' : 'Log in'} · Quantum Learning`; window.scrollTo(0, 0); }, [signup]);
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
  return <div className="q-public auth-page"><a href="#auth-form" className="q-skip">Skip to form</a>
    <aside className="auth-story" aria-label="Welcome to Quantum Learning"><Brand /><div className="auth-story-copy"><p className="public-eyebrow">A SPACE FOR YOUR NEXT DISCOVERY</p><h2>A little curiosity.<br />A whole new<br /><span>way to think.</span></h2><p>Your circuits. Your questions. Your next “aha.”<br />Keep them all in one place.</p></div>
      <div className="auth-visual" aria-label="Concept illustration: the Hadamard gate maps zero to an equal-amplitude superposition"><SoftSurface /><div className="auth-orbit"><span className="auth-orbit-top">|0⟩</span><i /><i /><i /><b>H</b><span className="auth-orbit-bottom">(|0⟩ + |1⟩) / √2</span></div><span className="auth-visual-caption">ONE SMALL GATE. A NEW PERSPECTIVE.</span></div>
      <div className="auth-story-footer"><span>QUANTUM LEARNING</span><span>LEARN BY MAKING ↗</span></div>
    </aside>
    <div className="auth-form-side"><header className="auth-mobile-brand"><Brand /></header><Link className="auth-back" href="/"><span aria-hidden="true">←</span> Back to home</Link>
      <main className="auth-form-wrap" id="auth-form" ref={formEntrance}><p className="public-eyebrow">{signup ? 'MAKE ROOM FOR YOUR IDEAS' : 'WELCOME BACK, EXPLORER'}</p><h1>{signup ? 'Create your account' : 'Log in'}</h1><p className="auth-intro">{signup ? 'A home for your experiments and the things you discover along the way.' : 'Pick up your experiments. Keep the good questions coming.'}</p>
        {auth.session ? <div className="public-message public-success"><p>You are signed in.</p><Link href="/account">Open your account <span aria-hidden="true">→</span></Link></div> : <>
          {!auth.client && !auth.loading && <p className="public-message" role="status">{auth.error ?? 'Accounts are not configured on this server yet. Guest exploration is available.'}</p>}
          <form className="auth-form" onSubmit={event => { event.preventDefault(); void submit(); }} aria-busy={pending}>
            <div className="auth-field"><label htmlFor="auth-email">Email</label><input id="auth-email" name="email" type="email" placeholder="you@example.com" autoComplete="email" autoCapitalize="none" spellCheck={false} required maxLength={254} value={email} disabled={pending} onChange={e => { setEmail(e.target.value); setError(''); }} /></div>
            <div className="auth-field"><label htmlFor="auth-password">Password</label><div className="auth-password"><input id="auth-password" name="password" type={showPassword ? 'text' : 'password'} placeholder={signup ? 'At least 12 characters' : 'Enter your password'} autoComplete={signup ? 'new-password' : 'current-password'} required minLength={signup ? 12 : 1} maxLength={128} value={password} disabled={pending} aria-describedby={signup ? 'password-help' : undefined} onChange={e => { setPassword(e.target.value); setError(''); }} />
              <button type="button" className="auth-password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{showPassword && <path d="m3 3 18 18" />}</svg></button></div>
              {signup && <p id="password-help" className="auth-helper">Use at least 12 characters. We’ll email you a link to confirm your account.</p>}</div>
            {error && <p className="public-message public-error" role="alert">{error}</p>}
            <button className="q-button q-button-primary auth-submit" disabled={pending || auth.loading || !auth.client}>{pending ? 'Please wait…' : signup ? 'Sign up' : 'Log in'}<Icon name="arrow" size={18} /></button>
          </form>
          {message && <div className="public-message public-success" role="status"><strong>Check your email</strong><p>{message}</p></div>}
          <p className="auth-switch"><span>{signup ? 'Already have an account?' : 'New to quantum?'}</span> <Link href={signup ? '/login' : '/signup'}>{signup ? 'Log in' : 'Create an account'}</Link></p>
        </>}
        <div className="auth-guest"><span>JUST EXPLORING?</span><Link href="/lab?workspace=free">Continue as guest <Icon name="arrow" size={17} /></Link><p>The Lab, lessons, and algorithms are open to everyone.</p></div>
      </main><footer className="auth-footer"><svg width="13" height="15" viewBox="0 0 20 22" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true"><rect x="3" y="9" width="14" height="11" rx="3" /><path d="M6 9V6a4 4 0 0 1 8 0v3" /><path d="M10 13v3" /></svg><span>Secure sign-in with Supabase. Your saved work belongs to you.</span></footer>
    </div>
  </div>;
}
