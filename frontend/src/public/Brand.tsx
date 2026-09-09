import { Link } from '../app/navigation';
import QuantumMark from '../app/QuantumMark';

export default function Brand() {
  return <Link href="/" className="public-brand" aria-label="Quantum Learning home">
    <span className="public-brand-mark" aria-hidden="true"><QuantumMark /></span>
    <span>quantum<span className="public-brand-sub">learning</span></span>
  </Link>;
}
