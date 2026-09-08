import { Link } from '../app/navigation';

export default function Brand() {
  return <Link href="/" className="public-brand" aria-label="Quantum Learning home">
    <span className="public-brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5"><ellipse cx="16" cy="16" rx="12" ry="5" transform="rotate(-45 16 16)" /><ellipse cx="16" cy="16" rx="12" ry="5" transform="rotate(45 16 16)" /><circle cx="16" cy="16" r="2" fill="currentColor" /></svg></span>
    <span>quantum<span className="public-brand-sub">learning</span></span>
  </Link>;
}
