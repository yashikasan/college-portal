import { useEffect, useState } from 'react';

type Api = (path: string, options?: RequestInit) => Promise<any>;
type Student = { id: string; displayName: string; institutionalId: string };
type Assignment = { id: string; academicYear: string; subject: { code: string }; division: { semester: number; name: string } };
type Assessment = { id: string; name: string; maximum: number; state: string; allocation: Assignment & { teacherId: string }; marks: { studentId: string; score: number }[] };
type PublishedMark = { id: string; score: number; assessment: { name: string; maximum: number; allocation: { subject: { code: string; name: string }; academicYear: string } } };

export function Results({ role, userId, api }: { role: string; userId: string; api: Api }) {
  const teacher = role === 'TEACHER' || role === 'HOD';
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [published, setPublished] = useState<PublishedMark[]>([]);
  const [form, setForm] = useState({ allocationId: '', name: '', maximum: 100 });
  const [selected, setSelected] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  async function refresh() {
    if (teacher) setAssessments((await api('/api/results/assessments')).assessments);
    if (role === 'STUDENT') setPublished((await api('/api/results/mine')).marks);
  }
  useEffect(() => {
    if (teacher) api('/api/attendance/assignments').then(data => setAssignments(data.assignments)).catch(cause => setError(cause.message));
    if (teacher || role === 'STUDENT') refresh().catch(cause => setError(cause.message));
  }, [role]);
  if (!teacher && role !== 'STUDENT') return null;
  async function create(event: React.FormEvent) {
    event.preventDefault(); setError(''); setMessage('');
    try { await api('/api/results/assessments', { method: 'POST', body: JSON.stringify(form) }); setForm({ allocationId: '', name: '', maximum: 100 }); await refresh(); setMessage('Assessment created.'); }
    catch (cause) { setError((cause as Error).message); }
  }
  async function select(id: string) {
    setSelected(id); setStudents([]); setScores({}); setError('');
    const assessment = assessments.find(item => item.id === id);
    if (!assessment) return;
    try {
      const data = await api(`/api/attendance/assignments/${encodeURIComponent(assessment.allocation.id)}/students`);
      setStudents(data.students);
      setScores(Object.fromEntries(data.students.map((student: Student) => [student.id, String(assessment.marks.find(mark => mark.studentId === student.id)?.score ?? '')])));
    } catch (cause) { setError((cause as Error).message); }
  }
  async function action(path: string, options: RequestInit) {
    setError(''); setMessage('');
    try { await api(path, options); await refresh(); setMessage('Saved successfully.'); }
    catch (cause) { setError((cause as Error).message); }
  }
  const current = assessments.find(item => item.id === selected);
  return <section className="panel"><p className="eyebrow">ASSESSMENTS</p><h2>{teacher ? 'Marks and publication' : 'My results'}</h2>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    {teacher ? <><form className="account-form" onSubmit={create}>
      <label>Class<select required value={form.allocationId} onChange={event => setForm({ ...form, allocationId: event.target.value })}><option value="">Select class</option>{assignments.map(item => <option key={item.id} value={item.id}>{item.subject.code} · Semester {item.division.semester} {item.division.name} · {item.academicYear}</option>)}</select></label>
      <label>Assessment<input required value={form.name} onChange={event => setForm({ ...form, name: event.target.value })}/></label><label>Maximum marks<input required type="number" min="1" max="1000" value={form.maximum} onChange={event => setForm({ ...form, maximum: Number(event.target.value) })}/></label><button>Create assessment</button>
    </form>
    {assessments.length ? <ul>{assessments.map(item => <li key={item.id}>{item.allocation.subject.code} · {item.name} / {item.maximum} · {item.state} {item.allocation.teacherId === userId && item.state === 'DRAFT' && <><button type="button" onClick={() => void select(item.id)}>Enter marks</button> <button type="button" onClick={() => void action(`/api/results/assessments/${item.id}/submit`, { method: 'POST' })}>Submit for review</button></>} {role === 'HOD' && item.state === 'SUBMITTED' && <button type="button" onClick={() => void action(`/api/results/assessments/${item.id}/publish`, { method: 'POST' })}>Publish</button>}</li>)}</ul> : <p className="muted">No assessments yet.</p>}
    {current && current.state === 'DRAFT' && <form className="account-form" onSubmit={event => { event.preventDefault(); void action(`/api/results/assessments/${current.id}/marks`, { method: 'PUT', body: JSON.stringify({ marks: students.map(student => ({ studentId: student.id, score: Number(scores[student.id]) })) }) }); }}><h3>{current.name} · maximum {current.maximum}</h3>{students.map(student => <label key={student.id}>{student.institutionalId} · {student.displayName}<input required type="number" min="0" max={current.maximum} value={scores[student.id] ?? ''} onChange={event => setScores({ ...scores, [student.id]: event.target.value })}/></label>)}<button disabled={!students.length}>Save marks</button></form>}</> : published.length ? <ul>{published.map(mark => <li key={mark.id}>{mark.assessment.allocation.subject.code} · {mark.assessment.name} ({mark.assessment.allocation.academicYear}) — {mark.score} / {mark.assessment.maximum}</li>)}</ul> : <p className="muted">No results published yet.</p>}
  </section>;
}
