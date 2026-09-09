import { useEffect, useRef } from 'react';
import { Link } from '../app/navigation';
import { ActionLink, Icon } from '../app/ui';
import { useAuth } from '../auth/AuthProvider';
import { templates } from '../templates';
import { useStateTrace } from '../lab/useStateTrace';
import Brand from './Brand';
import SoftSurface from './SoftSurface';
import { useEntrance } from '../app/useEntrance';
import './public.css';

const bell = templates.find(template => template.id === 'bell')!.request;

function BellExperiment() {
  const trace = useStateTrace(bell);
  const steps = ['Start with two qubits', 'Make a superposition', 'Connect their outcomes'];
  return <div className="home-experiment" aria-label="Interactive Bell-state experiment">
    <SoftSurface />
    <span className="field-label">A FIELD OF POSSIBILITIES</span>
    <div className="experiment-window">
      <header><span className="experiment-dot" /><span>bell-pair.qasm</span><span className="experiment-tag">TWO QUBITS · TWO GATES</span></header>
      <div className="experiment-title"><span className="public-eyebrow">YOUR FIRST QUANTUM CONNECTION</span><h2>Separate qubits.<br />Shared possibilities.</h2></div>
      <svg className="bell-circuit" viewBox="0 0 440 142" role="img" aria-label="Bell preparation: Hadamard on q0, then controlled-X from q0 to q1. Qubit zero is the rightmost output bit.">
        <g stroke="#bac2cf" strokeWidth="1.5"><path d="M78 43H410M78 105H410" /></g>
        <g fill="#5d6674" fontSize="15" fontFamily="monospace"><text x="20" y="48">q₀</text><text x="20" y="110">q₁</text><text x="64" y="48">|0⟩</text><text x="64" y="110">|0⟩</text></g>
        <g className="bell-gate" data-active={trace.index === 1 && !!trace.step}><rect x="148" y="23" width="40" height="40" rx="11" fill="#a88bfa" /><text x="168" y="49" textAnchor="middle" fill="#202833" fontSize="18">H</text></g>
        <g className="bell-gate" data-active={trace.index === 2 && !!trace.step} stroke="#6543b5" strokeWidth="2"><path d="M286 43V105" /><circle cx="286" cy="43" r="6" fill="#6543b5" /><circle cx="286" cy="105" r="16" fill="#eee8fb" /><path d="M276 105H296M286 95V115" /></g>
      </svg>
      {trace.step ? <div className="bell-output">
        <div className="bell-output-label"><span>Exact probabilities</span><span>Qiskit trace</span></div>
        <div className="bell-bars">{trace.snapshot!.response.basisOrder.map(label => <div key={label} className="bell-bar"><div className="bell-bar-well"><span style={{ height: `${trace.step!.probabilities[label]! * 100}%` }} /></div><strong>{(trace.step!.probabilities[label]! * 100).toFixed(0)}%</strong><code>|{label}⟩</code></div>)}</div>
        <div className="bell-step-control" aria-label="Bell experiment steps">{steps.map((label, index) => <button key={label} onClick={() => trace.setIndex(index)} aria-label={`Bell step ${index}: ${label}`} aria-pressed={trace.index === index}>{index + 1}</button>)}<p aria-live="polite">{steps[trace.index]}</p></div>
      </div> : <div className="bell-preview"><span>|ψ⟩</span><p>A Hadamard. A controlled-X.<br />Discover what happens in between.</p></div>}
      {trace.error && <p className="public-message public-error" role="alert">The simulator couldn’t connect. Try again, or explore the guided lesson below.</p>}
      <button className="q-button q-button-primary bell-run" onClick={() => void trace.run()} disabled={trace.loading}>{trace.loading ? 'Preparing your experiment…' : trace.snapshot ? 'Run Bell experiment again' : 'Run Bell experiment'}<Icon name="arrow" size={17} /></button>
      <p className="experiment-footnote">{trace.snapshot ? 'Actual ideal-state trace · q₀ is the rightmost bit · no sampling' : 'Runs on our quantum simulator. No account needed.'}</p>
    </div>
    <div className="field-caption"><span className="field-cursor">↗</span><span>Move across the field.<br /><strong>A little curiosity changes things.</strong></span></div>
  </div>;
}

function OrbitDiagram() {
  return <svg className="orbit-diagram" viewBox="0 0 300 230" role="img" aria-label="Concept illustration of a Bloch sphere with the plus state on the equator">
    <g fill="none" stroke="#9181ac" strokeWidth="1"><circle cx="150" cy="115" r="80" /><ellipse cx="150" cy="115" rx="80" ry="26" /><ellipse cx="150" cy="115" rx="31" ry="80" transform="rotate(24 150 115)" /><path d="M150 18v194M55 115h196" strokeDasharray="3 5" /></g>
    <path d="M150 115h80" stroke="#6543b5" strokeWidth="3" /><circle cx="230" cy="115" r="6" fill="#6543b5" />
    <g fill="#514563" fontSize="14"><text x="140" y="15">|0⟩</text><text x="140" y="230">|1⟩</text><text x="247" y="119">|+⟩</text></g>
  </svg>;
}

export default function Home() {
  const auth = useAuth();
  const heroEntrance = useEntrance<HTMLElement>('home');
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.title = 'Quantum Learning — A little curiosity. A quantum leap.';
    window.scrollTo(0, 0);
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-revealed'); observer.unobserve(entry.target); }
    }), { threshold: .08 });
    const nodes = root.current?.querySelectorAll('[data-reveal]');
    nodes?.forEach(node => { node.classList.add('will-reveal'); observer.observe(node); });
    return () => observer.disconnect();
  }, []);
  return <div className="q-public home" ref={root}>
    <a href="#main" className="q-skip">Skip to content</a>
    <header className="public-nav"><Brand /><nav aria-label="Public navigation"><a href="#approach">The approach</a><Link href="/learn">Learn</Link><Link href="/algorithms">Explore</Link></nav><div className="public-nav-actions"><Link className="public-login" href={auth.session ? '/account' : '/login'}>{auth.session ? 'Account' : 'Log in'}</Link><ActionLink href="/dashboard" secondary>Open workspace</ActionLink></div></header>
    <main id="main">
      <section className="home-hero" ref={heroEntrance}>
        <div className="home-hero-copy">
          <p className="public-eyebrow"><span className="tiny-orbit" aria-hidden="true" /> QUANTUM LEARNING PLATFORM</p>
          <h1>Learn quantum<br />computing<br /><span>by building it.</span></h1>
          <p className="home-intro">Explore qubits, quantum gates, circuits and algorithms through interactive simulations and visual experiments.</p>
          <div className="home-hero-actions"><ActionLink href="/lab?workspace=free">Build your first circuit</ActionLink><a className="home-how" href="#approach"><span aria-hidden="true">↓</span> See how learning works</a></div>
          <p className="home-guest-note">No quantum background needed. Start as a guest.</p>
          <p className="home-hero-tagline">Big ideas. Small qubits. <span>Your move.</span></p>
        </div>
        <BellExperiment />
      </section>
      <div className="home-principles"><span>BUILT FOR UNDERSTANDING</span><p>Real simulation</p><i /><p>Visible quantum states</p><i /><p>Learning through experiments</p></div>
      <section className="home-approach public-section" id="approach" data-reveal>
        <div className="public-section-heading"><div><p className="public-eyebrow">THINK IT. BUILD IT. SEE IT.</p><h2>Understanding is<br />something you make.</h2></div><p>A short explanation starts the question.<br />An experiment makes the answer yours.</p></div>
        <div className="approach-grid">
          <Link className="approach-card approach-state" href="/lab/states"><span className="card-index">01 / OBSERVE</span><OrbitDiagram /><div><h3>Give the invisible<br />a shape.</h3><p>Follow amplitudes, probabilities, and Bloch vectors as each gate changes the state.</p><span className="card-link">Enter State Explorer <Icon name="arrow" size={18} /></span></div></Link>
          <Link className="approach-card approach-build" href="/lab?workspace=free"><span className="card-index">02 / EXPERIMENT</span><div className="gate-composition" aria-hidden="true"><div><i /><b>H</b><i /><b>●</b><i /></div><div><i /><b>Rᵧ</b><i /><b>⊕</b><i /></div><span>ONE CHANGE. A NEW POSSIBILITY.</span></div><div><h3>Let your questions<br />become circuits.</h3><p>Place gates, adjust an angle, or write QASM. Run it on Qiskit Aer or PennyLane.</p><span className="card-link">Open Circuit Lab <Icon name="arrow" size={18} /></span></div></Link>
          <Link className="approach-card approach-learn" href="/learn"><span className="card-index">03 / UNDERSTAND</span><div className="learning-composition"><span>THE FOUNDATIONS</span>{['Measurement', 'Superposition', 'Phase & interference', 'Entanglement'].map((lesson, i) => <div key={lesson}><small>0{i + 1}</small>{lesson}<span>↗</span></div>)}</div><div><h3>A small step.<br />A bigger picture.</h3><p>Make a prediction, test the idea, and check your intuition with guided activities.</p><span className="card-link">Find your first lesson <Icon name="arrow" size={18} /></span></div></Link>
        </div>
      </section>
      <section className="home-algorithms public-section" data-reveal>
        <div className="algorithm-art" aria-hidden="true"><div className="algorithm-art-top"><span>GROVER’S SEARCH</span><span>AMPLIFY THE POSSIBILITY</span></div><div className="search-tiles">{Array.from({ length: 4 }, (_, i) => <span key={i} data-marked={i === 2}>{i.toString(2).padStart(2, '0')}</span>)}</div><p>Mark → reflect → amplify</p><small>Concept illustration · choose a target in the experiment</small></div>
        <div className="home-editorial-copy"><p className="public-eyebrow">FROM GATES TO BIGGER QUESTIONS</p><h2>Don’t just read<br />the algorithm.<br /><span>Take it apart.</span></h2><p>Explore interference with Deutsch–Jozsa. Amplify a marked state with Grover. Follow an optimizer through VQE and QAOA.</p><p>Change the inputs. Inspect the circuit. Let the actual results lead the explanation.</p><ActionLink href="/algorithms" secondary>Explore the algorithms</ActionLink></div>
      </section>
      <section className="home-guided" data-reveal><div className="home-guided-inner"><div><p className="public-eyebrow">START WITH ONE GOOD QUESTION</p><h2>What happens when<br />you apply H twice?</h2><p>One gate opens the possibilities. The second brings them back together. Discover interference in your first guided experiment.</p><ActionLink href="/lab?lesson=superposition&experiment=hh" secondary>Try the guided experiment</ActionLink></div><div className="guided-equation" aria-label="Hadamard applied twice takes the zero state back to zero"><span>|0⟩</span><i /><b>H</b><i /><b>H</b><i /><span>|0⟩</span><small>A SMALL CIRCUIT. A FUNDAMENTAL IDEA.</small></div></div></section>
      <section className="home-support public-section" data-reveal><div><p className="public-eyebrow">ROOM TO ASK. ROOM TO GROW.</p><h2>Keep your curiosity<br />close at hand.</h2></div><div className="home-support-copy"><h3>A tutor that knows the context.</h3><p>The tutor interface follows your lesson and circuit, with grounded explanations and circuit suggestions when a provider is configured. Live AI is currently unavailable; all guided lessons work independently.</p><Link href="/learn" className="q-text-link">Explore the guided lessons <Icon name="arrow" size={17} /></Link><hr /><h3>Your experiments, ready for next time.</h3><p>Create an account to save circuits and your learning record. You can explore every experiment as a guest.</p><Link href="/signup" className="q-text-link">Make a space for your ideas <Icon name="arrow" size={17} /></Link></div></section>
      <section className="home-final" data-reveal><p className="public-eyebrow">YOUR NEXT “AHA” STARTS HERE</p><h2>Go on. Change a gate.</h2><ActionLink href="/lab?workspace=free">Start building</ActionLink></section>
    </main>
    <footer className="public-footer"><Brand /><p>Learn by questioning.<br />Understand by making.</p><nav aria-label="Footer navigation"><Link href="/learn">Learn</Link><Link href="/lab?workspace=free">Circuit Lab</Link><Link href="/challenges">Challenges</Link><Link href="/account">Your account</Link></nav><span>QUANTUM LEARNING<br />SIH 2026</span></footer>
  </div>;
}
