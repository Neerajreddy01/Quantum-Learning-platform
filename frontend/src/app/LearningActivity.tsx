import { useChallengeProgress } from '../challenges/progress';
import type { SavedCircuit } from '../auth/api';
import type { useCurriculumProgress } from './curriculum';
import { Link } from './navigation';
import { Badge, Icon } from './ui';

export default function LearningActivity({ lessons, circuits = [] }: {
  lessons: ReturnType<typeof useCurriculumProgress>; circuits?: SavedCircuit[];
}) {
  const challenges = useChallengeProgress();
  const completedLessons = lessons.filter(lesson => lesson.complete).length;
  const experiments = lessons.reduce((total, lesson) => total + lesson.experiments, 0);
  const completedChallenges = Object.entries(challenges).filter(([, record]) => record.completedAt && record.best?.valid && record.best.targetAchieved);
  const milestones = [
    { title: 'Make an observation', complete: experiments > 0, detail: 'Collect your first verified lesson experiment.', href: '/learn', icon: 'sphere' as const },
    { title: 'Make the idea stick', complete: completedLessons > 0, detail: 'Complete a foundation lesson and its required activities.', href: '/learn', icon: 'learn' as const },
    { title: 'Meet the challenge', complete: completedChallenges.length > 0, detail: 'Achieve a challenge target with server-verified evidence.', href: '/challenges', icon: 'challenges' as const },
  ];
  const events = [
    ...circuits.map(circuit => ({ id: `circuit-${circuit.id}`, title: circuit.title, date: circuit.updatedAt, label: 'Saved circuit updated · Account', href: `/lab?saved=${circuit.id}` })),
    ...completedChallenges.map(([id, record]) => ({ id: `challenge-${id}`, title: record.title, date: record.completedAt!, label: 'Challenge completed · This tab', href: `/challenges/${id}` })),
  ].filter(event => Number.isFinite(Date.parse(event.date)))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 5);
  return <div className="q-activity-grid">
    <section className="q-activity-panel" aria-label="Learning milestones"><div className="q-section-heading"><div><p className="q-eyebrow">SMALL WINS. REAL UNDERSTANDING.</p><h2>Your milestones</h2></div><Badge>Tab session</Badge></div>
      <ul className="q-milestones">{milestones.map(milestone => <li key={milestone.title} data-complete={milestone.complete}><span className="q-milestone-mark" aria-hidden="true">{milestone.complete ? '✓' : <Icon name={milestone.icon} size={21} />}</span><div><Link href={milestone.href}>{milestone.title}</Link><p>{milestone.detail}</p></div><span className="q-milestone-status">{milestone.complete ? 'Achieved' : 'To discover'}</span></li>)}</ul>
      <p className="q-muted">Milestones reflect your lesson experiments, completed foundations, and verified challenge results in this tab.</p>
    </section>
    <section className="q-activity-panel" aria-label="Recent quantum activity"><div className="q-section-heading"><div><p className="q-eyebrow">THE IDEAS YOU’VE PUT INTO ACTION</p><h2>Recent activity</h2></div></div>
      {events.length ? <ol className="q-activity-timeline">{events.map(event => <li key={event.id}><span aria-hidden="true" /><div><p>{event.label}</p><Link href={event.href}>{event.title}</Link><time dateTime={event.date}>{new Date(event.date).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time></div></li>)}</ol>
        : <div className="q-activity-empty"><Icon name="progress" size={34} /><h3>A story you’ll write by doing.</h3><p>Completed challenges and saved-circuit updates will appear here. Your next experiment is a good place to start.</p><Link className="q-text-link" href="/challenges">Find a challenge <Icon name="arrow" size={16} /></Link></div>}
      <p className="q-muted">Circuit updates come from your recent account library. Challenge completion times belong to this tab.</p>
    </section>
  </div>;
}
