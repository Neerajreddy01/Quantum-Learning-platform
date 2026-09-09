import type { ComplexAmplitude } from '../api/types';

export const displayTolerance = 1e-10;
export function formatNumber(value: number) {
  const display = Math.abs(value) < displayTolerance ? 0 : Math.abs(value - 1) < displayTolerance ? 1 : value;
  return display !== 0 && Math.abs(display) < 0.0001 ? display.toExponential(4) : display.toFixed(4);
}

/** Reveal a fixed-size fill: no per-frame layout or scaled rounded corners. */
export function ProbabilityFill({ fraction }: { fraction: number }) {
  const remaining = 100 - Math.min(1, Math.max(0, fraction)) * 100;
  return <span style={{ clipPath: `inset(0 ${remaining}% 0 0 round var(--lab-bar-radius, 3px))` }} />;
}

export function ProbabilityBars({ probabilities, prefix = 'lab' }: { probabilities: Record<string, number>; prefix?: string }) {
  return <ul className="lab-probability-list">
    {Object.entries(probabilities).sort(([a], [b]) => a.localeCompare(b)).map(([label, probability]) => (
      <li key={label} data-testid={`${prefix}-probability-${label}`} title={`Probability: ${probability}`}>
        <div className="lab-bar-label"><code>|{label}⟩</code><span>{formatNumber(probability)} <small>({formatNumber(probability * 100)}%)</small></span></div>
        <div className="lab-bar-track" aria-hidden="true"><ProbabilityFill fraction={probability} /></div>
      </li>
    ))}
  </ul>;
}

export function StatevectorTable({ statevector, basis, label = 'Statevector amplitudes' }: { statevector: ComplexAmplitude[]; basis: string[]; label?: string }) {
  return <div className="lab-table-scroll" role="region" aria-label={label} tabIndex={0}>
    <table className="lab-statevector-table">
      <thead><tr><th scope="col">Basis</th><th scope="col">Real</th><th scope="col">Imaginary</th></tr></thead>
      <tbody>{statevector.map((amplitude, index) => <tr key={index}>
        <th scope="row"><code>|{basis[index]}⟩</code></th>
        {[amplitude.real, amplitude.imag].map((component, part) => {
          const extent = Math.min(1, Math.abs(component)) * 48;
          // These are the same endpoints as the previous width/left geometry.
          const left = component < 0 ? 50 - extent : 50;
          const right = 100 - left - extent;
          return <td key={part} title={String(component)}><span className="amplitude-component"><i aria-hidden="true" data-negative={component < 0} style={{ clipPath: `inset(0 ${right}% 0 ${left}% round 3px)` }} />{formatNumber(component)}</span></td>;
        })}
      </tr>)}</tbody>
    </table>
  </div>;
}
