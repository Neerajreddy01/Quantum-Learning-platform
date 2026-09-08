import type { SimulationRequest } from '../api/types';
import { validCircuitDraft } from '../lab/useCircuitEditor';

export interface SavedCircuit {
  id: string; userId: string; title: string; description: string; circuitData: SimulationRequest;
  version: number; createdAt: string; updatedAt: string;
}
export interface Profile { id: string; displayName: string; createdAt: string; updatedAt: string }
export interface AccountProgress {
  lessons: { lessonId: string; completedAt: string; source: string }[];
  attempts: { submissionId: string; challengeId: string; score: number; targetAchieved: boolean; createdAt: string }[];
}
export const validId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export function savedCircuit(value: unknown, userId: string): SavedCircuit {
  const row = value as SavedCircuit;
  if (!row || row.userId !== userId || typeof row.id !== 'string' || !validId(row.id) || !validCircuitDraft(row.circuitData)
    || typeof row.title !== 'string' || typeof row.description !== 'string' || !Number.isInteger(row.version) || row.version < 1
    || !Number.isFinite(Date.parse(row.updatedAt)) || !Number.isFinite(Date.parse(row.createdAt))) throw new Error('Saved circuit could not be validated for this account. Your draft is safe.');
  return row;
}
export async function accountRequest(path: string, token: string, signal: AbortSignal, method = 'GET', body?: unknown): Promise<unknown> {
  const timeout = AbortSignal.timeout(30_000);
  try {
    const response = await fetch('/api/account' + path, { method, credentials: 'omit',
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.any([signal, timeout]) });
    if (response.status === 204) return null;
    const data: unknown = await response.json();
    if (!response.ok) {
      const detail = data as { error?: { message?: unknown } };
      throw new Error(typeof detail.error?.message === 'string' ? detail.error.message : `Account service unavailable (HTTP ${response.status}).`);
    }
    return data;
  } catch (error) {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (timeout.aborted) throw new Error('Account service timed out. Check your saved records before retrying.');
    if (error instanceof TypeError || error instanceof SyntaxError) throw new Error('Account service unavailable. Your local work is safe.');
    throw error;
  }
}
