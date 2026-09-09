import { useEffect, useState } from 'react';
import { useAuth } from './AuthProvider';
import { accountRequest, savedCircuit, type Profile, type SavedCircuit } from './api';

/** Read-only dashboard summary. The caller is keyed by owner to isolate accounts. */
export function useAccountOverview(userId: string | undefined) {
  const auth = useAuth();
  const [overview, setOverview] = useState<{ name: string; circuits: SavedCircuit[] } | null>(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!userId || !auth.storageConfigured) return;
    const controller = new AbortController(); setError(false);
    void (async () => {
      const token = await auth.token(userId);
      const [profile, rows] = await Promise.all([
        accountRequest('/profile', token, controller.signal),
        accountRequest('/circuits?offset=0', token, controller.signal),
      ]);
      const p = profile as Profile;
      if (!p || p.id !== userId || typeof p.displayName !== 'string' || !Array.isArray(rows)) throw new Error('Invalid summary');
      const circuits = rows.map(row => savedCircuit(row, userId));
      if (!controller.signal.aborted) setOverview({ name: p.displayName.trim(), circuits: circuits.slice(0, 3) });
    })().catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
    // token() checks the current SDK session and expected owner on each call.
  }, [userId, auth.storageConfigured, revision]);
  return { overview, error, retry: () => setRevision(value => value + 1) };
}
