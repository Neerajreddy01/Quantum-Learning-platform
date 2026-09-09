import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AuthClient, type Session } from '@supabase/auth-js';
type SupabaseAuth = InstanceType<typeof AuthClient>;

interface AuthConfig { configured: boolean; storageConfigured: boolean; url: string | null; publishableKey: string | null }
interface AuthState {
  loading: boolean; session: Session | null; client: SupabaseAuth | null; error: string | null;
  storageConfigured: boolean;
  token: (expectedUser: string) => Promise<string>;
}
const Context = createContext<AuthState | null>(null);
let initialized: Promise<{ client: SupabaseAuth | null; config: AuthConfig }> | null = null;

function initialize() {
  if (!initialized) initialized = (async () => {
    const response = await fetch('/api/account/config', { credentials: 'omit', signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error('Account service unavailable. Guest exploration still works.');
    const config = await response.json() as AuthConfig;
    if (typeof config.configured !== 'boolean' || typeof config.storageConfigured !== 'boolean') throw new Error('Invalid account configuration.');
    if (!config.configured) return { client: null, config };
    if (!config.url || !config.publishableKey) throw new Error('Account configuration is incomplete.');
    const origin = new URL(config.url);
    if (origin.origin !== config.url || (origin.protocol !== 'https:' && !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname))) throw new Error('Invalid account service origin.');
    return { config, client: new AuthClient({ url: config.url + '/auth/v1',
      headers: { apikey: config.publishableKey }, storageKey: `qlp-auth-${origin.host}`,
      autoRefreshToken: true, persistSession: true, flowType: 'pkce', debug: false,
      // This predicate identifies IMPLICIT callbacks in auth-js. A plain
      // /account visit is not a callback; PKCE codes are detected by the SDK.
      detectSessionInUrl: (url, params) => url.pathname === '/account' && Boolean(params.access_token || params.error || params.error_description || params.error_code),
      fetch: (input, init) => fetch(input, { ...init, credentials: 'omit',
        signal: AbortSignal.any([...(init?.signal ? [init.signal] : []), AbortSignal.timeout(10_000)]) }),
    }) };
  })().catch((error: unknown) => { initialized = null; throw error; });
  return initialized;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<AuthState, 'token'>>({ loading: true, session: null, client: null, error: null, storageConfigured: false });
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    void initialize().then(({ client, config }) => {
      if (cancelled) return;
      if (!client) { setState({ loading: false, client, session: null, error: null, storageConfigured: false }); return; }
      // Subscribe once per mount; INITIAL_SESSION includes SDK restoration and
      // refresh. Never await another SDK method inside this callback.
      const { data } = client.onAuthStateChange((_event, session) => {
        if (cancelled) return;
        const next = { loading: false, client, session, error: null, storageConfigured: config.storageConfigured };
        latest.current = next;
        setState(next);
      });
      unsubscribe = () => data.subscription.unsubscribe();
      void client.initialize().then(({ error }) => { if (!cancelled && error) setState({ loading: false, client, session: null, error: 'Session restoration failed. Please sign in again.', storageConfigured: config.storageConfigured }); });
    }).catch(() => { if (!cancelled) setState({ loading: false, client: null, session: null, error: 'Account service unavailable. Guest exploration still works.', storageConfigured: false }); });
    return () => { cancelled = true; unsubscribe?.(); };
  }, []);
  async function token(expectedUser: string) {
    const client = latest.current.client;
    if (!client || latest.current.session?.user.id !== expectedUser) throw new Error('Your account changed. Please sign in again.');
    const { data, error } = await client.getSession();
    if (error || !data.session || data.session.user.id !== expectedUser || latest.current.session?.user.id !== expectedUser) throw new Error('Your account changed or expired. Please sign in again.');
    return data.session.access_token;
  }
  return <Context.Provider value={{ ...state, token }}>{children}</Context.Provider>;
}

export function useAuth() {
  const auth = useContext(Context);
  if (!auth) throw new Error('AuthProvider is required.');
  return auth;
}
