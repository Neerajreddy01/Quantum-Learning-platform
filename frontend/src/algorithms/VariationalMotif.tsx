/** Circuit/graph illustrations only. Numerical evidence is supplied by the backend results. */
export default function VariationalMotif({ id }: { id: 'vqe' | 'qaoa' }) {
  return id === 'vqe' ? <svg className="algorithm-motif variational-motif" viewBox="0 0 480 210" role="img" aria-label="VQE ansatz illustration: two initial RY rotations, controlled-X, then two final RY rotations.">
    <g stroke="#b7accb" fill="none"><path d="M30 70H450M30 140H450" /><path d="M241 70v70" stroke="#7859a8" strokeWidth="2" /></g>
    <g fill="#f8f5fc" stroke="#b7a0d4">{[[85,49],[85,119],[325,49],[325,119]].map(([x,y],i) => <rect key={i} x={x} y={y} width="62" height="42" rx="12" />)}</g>
    <g fill="#634889" fontSize="16" textAnchor="middle" fontFamily="monospace"><text x="116" y="76">Rᵧ(θ₀)</text><text x="116" y="146">Rᵧ(θ₁)</text><text x="356" y="76">Rᵧ(θ₂)</text><text x="356" y="146">Rᵧ(θ₃)</text></g>
    <circle cx="241" cy="70" r="6" fill="#7859a8" /><circle cx="241" cy="140" r="16" fill="#dcccfa" stroke="#7859a8" strokeWidth="2" /><path d="M230 140h22M241 129v22" stroke="#7859a8" strokeWidth="2" />
    <text x="240" y="197" textAnchor="middle" fill="#7b688e" fontSize="10" letterSpacing="1.5">PREPARE · ENTANGLE · ADJUST</text>
  </svg> : <svg className="algorithm-motif variational-motif" viewBox="0 0 480 210" role="img" aria-label="Conceptual MaxCut illustration: a triangle divided into two groups. Two of its three edges cross the partition.">
    <path d="M240 25v150" stroke="#a9b3c3" strokeDasharray="4 6" />
    <path d="M130 57v91" stroke="#bdc7d3" strokeWidth="3" /><path d="m130 57 218 46-218 45" stroke="#8061b2" strokeWidth="4" fill="none" />
    <g stroke="#a8b6c9" fill="#e9eff5"><circle cx="130" cy="57" r="24" /><circle cx="130" cy="148" r="24" /></g><circle cx="348" cy="103" r="24" fill="#aa8ce8" stroke="#997ac9" />
    <g textAnchor="middle" fill="#46576c" fontSize="15" fontFamily="monospace"><text x="130" y="62">0</text><text x="130" y="153">1</text><text x="348" y="108">2</text></g>
    <text x="240" y="197" textAnchor="middle" fill="#68768b" fontSize="10" letterSpacing="1.5">ONE GRAPH · TWO GROUPS · A BETTER CUT</text>
  </svg>;
}
