import { useEffect, useState } from 'react';

type Api = (path: string, options?: RequestInit) => Promise<any>;
type Band = { minimumPercent: number; grade: string; points: number; passed?: boolean | null };
type Scheme = { id: string; academicYear: string; bands: Band[] };
type Subject = { id: string; code: string; name: string };
type Requirement = { id: string; academicYear: string; name: string; maximum: number; subject: Subject };

export function GradeSchemes({ role, api }: { role: string; api: Api }) {
  const allowed = role === 'HOD' || role === 'SUPER_ADMIN';
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [academicYear, setAcademicYear] = useState('');
  const [bands, setBands] = useState<Band[]>([{ minimumPercent: 0, grade: '', points: 0 }]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [plan, setPlan] = useState({ subjectId: '', academicYear: '', name: '', maximum: 100 });
  async function refresh() {
    const [schemeData, requirementData, subjectData] = await Promise.all([api('/api/results/grade-schemes'), api('/api/results/requirements'), api('/api/academics/subjects')]);
    setSchemes(schemeData.schemes); setRequirements(requirementData.requirements); setSubjects(subjectData.subjects);
  }
  useEffect(() => { if (allowed) refresh().catch(cause => setError(cause.message)); }, [role]);
  if (!allowed) return null;
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setMessage(''); setError('');
    try {
      await api('/api/results/grade-schemes', { method: 'POST', body: JSON.stringify({ academicYear, bands }) });
      setAcademicYear(''); setBands([{ minimumPercent: 0, grade: '', points: 0 }]); await refresh(); setMessage('Grading scheme saved.');
    } catch (cause) { setError((cause as Error).message); }
  }
  function change(index: number, update: Partial<Band>) { setBands(bands.map((band, position) => position === index ? { ...band, ...update } : band)); }
  async function addRequirement(event: React.FormEvent) {
    event.preventDefault(); setMessage(''); setError('');
    try { await api('/api/results/requirements', { method: 'POST', body: JSON.stringify(plan) }); await refresh(); setMessage('Assessment requirement saved.'); }
    catch (cause) { setError((cause as Error).message); }
  }
  return <section className="panel"><p className="eyebrow">GRADING</p><h2>Grading schemes</h2><p className="muted">Define grade thresholds for an academic year. Include a band starting at 0%.</p>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    <form onSubmit={submit} className="account-form"><label>Academic year<input required pattern="[0-9]{4}-[0-9]{4}" placeholder="2026-2027" value={academicYear} onChange={event => setAcademicYear(event.target.value)}/></label>
      {bands.map((band, index) => <div key={index}><label>Minimum percentage<input required type="number" min="0" max="100" step="0.01" value={band.minimumPercent} onChange={event => change(index, { minimumPercent: Number(event.target.value) })}/></label><label>Grade<input required maxLength={20} value={band.grade} onChange={event => change(index, { grade: event.target.value })}/></label><label>Grade points<input required type="number" min="0" max="10" step="0.01" value={band.points} onChange={event => change(index, { points: Number(event.target.value) })}/></label><label>Outcome<select required value={band.passed === undefined || band.passed === null ? '' : String(band.passed)} onChange={event => change(index, { passed: event.target.value === 'true' })}><option value="">Select outcome</option><option value="true">Pass</option><option value="false">Fail</option></select></label>{bands.length > 1 && <button type="button" onClick={() => setBands(bands.filter((_, position) => position !== index))}>Remove band</button>}</div>)}
      <button type="button" onClick={() => setBands([...bands, { minimumPercent: 0, grade: '', points: 0 }])}>Add band</button><button>Save scheme</button>
    </form>
    {schemes.map(scheme => <article key={scheme.id}><h3>{scheme.academicYear}</h3><ul>{scheme.bands.map(band => <li key={band.minimumPercent}>{band.minimumPercent}% and above · {band.grade} · {band.points} points</li>)}</ul></article>)}
    {role === 'HOD' && <><h3>Required assessments</h3><form className="account-form" onSubmit={addRequirement}>
      <label>Subject<select required value={plan.subjectId} onChange={event => setPlan({ ...plan, subjectId: event.target.value })}><option value="">Select subject</option>{subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.code} · {subject.name}</option>)}</select></label>
      <label>Academic year<input required pattern="[0-9]{4}-[0-9]{4}" placeholder="2026-2027" value={plan.academicYear} onChange={event => setPlan({ ...plan, academicYear: event.target.value })}/></label><label>Assessment name<input required value={plan.name} onChange={event => setPlan({ ...plan, name: event.target.value })}/></label><label>Maximum marks<input type="number" min="1" max="1000" required value={plan.maximum} onChange={event => setPlan({ ...plan, maximum: Number(event.target.value) })}/></label><button>Add requirement</button>
    </form><ul>{requirements.map(item => <li key={item.id}>{item.academicYear} · {item.subject.code} · {item.name} / {item.maximum}</li>)}</ul></>}
  </section>;
}
