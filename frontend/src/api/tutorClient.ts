import { circuitKey, validCircuitDraft } from '../lab/useCircuitEditor';
import type { CircuitFacts, TutorRequest, TutorResponse } from '../tutor/types';
import type { ComplexAmplitude, SimulationRequest } from './types';

const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const text = (v: unknown, max: number): v is string => typeof v === 'string' && !!v.trim() && v.length <= max;
const optionalText = (v: unknown, max: number) => v === null || text(v, max);

// Render our own messages, never an arbitrary proxy/provider response body.
const errors = {
  tutor_not_configured: 'AI Tutor is not configured on this server. Lessons and circuit tools still work.',
  tutor_rate_limited: 'The tutor request limit was reached. Wait a minute, then retry.',
  tutor_busy: 'The tutor is busy helping other learners. Please retry shortly.',
  provider_unavailable: 'The AI provider is temporarily unavailable. Your circuit is unchanged. Please retry later.',
  invalid_provider_response: 'The tutor response failed validation. No answer or circuit change was accepted. Please retry.',
  grounding_failed: 'Qiskit could not verify this circuit. Try tracing it in the Lab before asking again.',
  tutor_timeout: 'The tutor timed out. Please retry.',
  tutor_failed: 'The tutor could not complete this request. Please retry.',
  request_cancelled: 'Tutor request cancelled. No changes were made.',
  request_timeout: 'Sending the question timed out. Check your connection and retry.',
  request_too_large: 'The question and context are too large. Shorten the conversation or circuit.',
  invalid_request: 'Check your question and circuit inputs, then retry. Use up to 2000 characters and a supported circuit.',
  connection_failed: 'AI Tutor unavailable. Check your connection and the backend, then retry.',
} as const;

export class TutorClientError extends Error {
  constructor(readonly code: keyof typeof errors) { super(errors[code]); this.name = 'TutorClientError'; }
}

/** Check computed facts and their request identity before presenting them as facts. */
export function validTutorFacts(v: unknown, request: SimulationRequest, selectedStep: number | null): v is CircuitFacts {
  if (!record(v) || v.source !== 'qiskit-trace' || v.bitOrder !== 'q[n-1]...q[0]' || v.samplingPerformed !== false
    || !validCircuitDraft(v.circuit) || circuitKey(v.circuit) !== circuitKey(request)
    || v.selectedStep !== (selectedStep ?? request.gates.length) || v.totalSteps !== request.gates.length + 1
    || !Array.isArray(v.snapshots) || !v.snapshots.length || v.snapshots.length > 17) return false;
  const indices = new Set<number>();
  for (const step of v.snapshots) {
    if (!record(step) || !Number.isInteger(step.index) || !finite(step.index) || step.index < 0 || step.index > request.gates.length || indices.has(step.index)) return false;
    indices.add(step.index);
    const gate = request.gates[step.index - 1];
    if (gate ? !record(step.gate) || step.gate.id !== gate.id || step.gate.type !== gate.type
      || JSON.stringify(step.gate.targets) !== JSON.stringify(gate.targets) || JSON.stringify(step.gate.controls) !== JSON.stringify(gate.controls) : step.gate !== null) return false;
    if (!record(step.probabilities) || !Array.isArray(step.statevector) || step.statevector.length !== 2 ** request.numQubits
      || Object.keys(step.probabilities).length !== step.statevector.length || !Array.isArray(step.qubits) || step.qubits.length !== request.numQubits) return false;
    let sum = 0;
    for (const [index, amplitude] of step.statevector.entries()) {
      const p = step.probabilities[index.toString(2).padStart(request.numQubits, '0')];
      if (!record(amplitude) || !finite(amplitude.real) || !finite(amplitude.imag) || !finite(p) || p < 0 || p > 1 + 1e-10
        || Math.abs(p - amplitude.real ** 2 - amplitude.imag ** 2) > 1e-10) return false;
      sum += p;
    }
    if (Math.abs(sum - 1) > 1e-10) return false;
    for (const [q, reduced] of step.qubits.entries()) {
      if (!record(reduced) || reduced.qubit !== q || !record(reduced.blochVector)) return false;
      const { x, y, z } = reduced.blochVector;
      if (!finite(x) || !finite(y) || !finite(z) || x * x + y * y + z * z > 1 + 1e-10) return false;
      // Independent basis contraction checks the reduced Bloch values against
      // the verified joint amplitudes, including the complex Y sign and q0 order.
      const amplitudes = step.statevector as ComplexAmplitude[];
      let expectedX = 0, expectedY = 0, expectedZ = 0;
      for (let i = 0; i < amplitudes.length; i++) {
        if (i & (1 << q)) continue;
        const a = amplitudes[i]!, b = amplitudes[i | (1 << q)]!;
        expectedX += 2 * (a.real * b.real + a.imag * b.imag);
        expectedY += 2 * (a.real * b.imag - a.imag * b.real);
        expectedZ += a.real ** 2 + a.imag ** 2 - b.real ** 2 - b.imag ** 2;
      }
      if ([x - expectedX, y - expectedY, z - expectedZ].some((delta) => Math.abs(delta) > 1e-10)) return false;
    }
  }
  return indices.has(v.selectedStep as number) && indices.has(0) && indices.has(request.gates.length);
}

function validResponse(v: unknown, request: TutorRequest): v is TutorResponse {
  if (!record(v) || v.explanationSource !== 'ai' || !text(v.answer, 6000) || !optionalText(v.deeper, 4000)
    || !optionalText(v.followUp, 300) || v.lessonId !== request.lessonId
    || (request.circuit ? !validTutorFacts(v.facts, request.circuit, request.selectedStep) : v.facts !== null)) return false;
  if (v.suggestion === null) return true;
  const s = v.suggestion;
  return record(s) && text(s.title, 100) && text(s.rationale, 600) && validCircuitDraft(s.circuit)
    && s.circuit.gates.length <= 32 && validTutorFacts(s.facts, s.circuit, null);
}

export async function askTutor(request: TutorRequest, signal: AbortSignal): Promise<TutorResponse> {
  const timeout = AbortSignal.timeout(55_000);
  try {
    const response = await fetch('/api/ai/tutor', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'omit', body: JSON.stringify(request), signal: AbortSignal.any([signal, timeout]),
    });
    const raw = await response.text();
    let body: unknown;
    try { body = JSON.parse(raw); } catch { /* A proxy failure can be plain text. */ }
    if (!response.ok) {
      const code = record(body) && record(body.error) ? body.error.code : null;
      if (typeof code === 'string' && Object.hasOwn(errors, code)) throw new TutorClientError(code as keyof typeof errors);
      throw new TutorClientError(response.status === 429 ? 'tutor_rate_limited' : 'provider_unavailable');
    }
    if (!validResponse(body, request)) throw new TutorClientError('invalid_provider_response');
    return body;
  } catch (cause) {
    if (signal.aborted) throw new DOMException('Tutor request cancelled.', 'AbortError');
    if (timeout.aborted) throw new TutorClientError('tutor_timeout');
    if (cause instanceof TypeError) throw new TutorClientError('connection_failed');
    throw cause;
  }
}
