import { useEffect, useState } from 'react';

type Person = { id: string; displayName: string; institutionalId: string; role: string };
type Division = { id: string; semester: number; name: string };
type Subject = { id: string; semester: number; code: string; name: string };
type RecordRow = { id: string; academicYear: string; division: Division; student?: Person; teacher?: Person; subject?: Subject };
type Api = (path: string, options?: RequestInit) => Promise<any>;

export function ClassManagement({ role, api }: { role: string; api: Api }) {
  const canEnroll = role === 'MANAGEMENT' || role === 'SUPER_ADMIN';
  const canAllocate = role === 'HOD' || role === 'SUPER_ADMIN';
  const [people, setPeople] = useState<Person[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [enrollments, setEnrollments] = useState<RecordRow[]>([]);
  const [allocations, setAllocations] = useState<RecordRow[]>([]);
  const [enrollment, setEnrollment] = useState({ studentId: '', divisionId: '', academicYear: '' });
  const [allocation, setAllocation] = useState({ teacherId: '', subjectId: '', divisionId: '', academicYear: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function refresh() {
    try {
      const [p, d, s, e, a] = await Promise.all([
        api('/api/academics/people'), api('/api/academics/divisions'), api('/api/academics/subjects'),
        canEnroll ? api('/api/academics/enrollments') : Promise.resolve({ enrollments: [] }),
        canAllocate ? api('/api/academics/allocations') : Promise.resolve({ allocations: [] }),
      ]);
      setPeople(p.people); setDivisions(d.divisions); setSubjects(s.subjects);
      setEnrollments(e.enrollments); setAllocations(a.allocations);
    } catch (cause) { setError((cause as Error).message); }
  }
  useEffect(() => { if (canEnroll || canAllocate) void refresh(); }, [role]);
  useEffect(() => {
    const update = () => { if (canEnroll || canAllocate) void refresh(); };
    window.addEventListener('campuscore:accounts-changed', update);
    window.addEventListener('focus', update);
    return () => { window.removeEventListener('campuscore:accounts-changed', update); window.removeEventListener('focus', update); };
  }, [role]);
  if (!canEnroll && !canAllocate) return null;

  async function submit(event: React.FormEvent, path: string, body: object) {
    event.preventDefault(); setError(''); setSuccess('');
    try {
      await api(path, { method: 'POST', body: JSON.stringify(body) });
      setSuccess('Saved successfully.');
      await refresh();
    } catch (cause) { setError((cause as Error).message); }
  }
  const divisionOptions = divisions.map(item => <option key={item.id} value={item.id}>Semester {item.semester} · Division {item.name}</option>);
  return <section className="panel">
    <p className="eyebrow">ACADEMIC ADMINISTRATION</p><h2>Classes and assignments</h2>
    {error && <p className="error" role="alert">{error}</p>}{success && <p className="success" role="status">{success}</p>}
    {canEnroll && <><h3>Enroll a student</h3><form className="account-form" onSubmit={event => submit(event, '/api/academics/enrollments', enrollment)}>
      <label>Student<select required value={enrollment.studentId} onChange={event => setEnrollment({ ...enrollment, studentId: event.target.value })}><option value="">Select student</option>{people.filter(p => p.role === 'STUDENT').map(p => <option key={p.id} value={p.id}>{p.institutionalId} · {p.displayName}</option>)}</select></label>
      <label>Division<select required value={enrollment.divisionId} onChange={event => setEnrollment({ ...enrollment, divisionId: event.target.value })}><option value="">Select division</option>{divisionOptions}</select></label>
      <label>Academic year<input required pattern="[0-9]{4}-[0-9]{4}" placeholder="2026-2027" value={enrollment.academicYear} onChange={event => setEnrollment({ ...enrollment, academicYear: event.target.value })}/></label><button>Enroll student</button>
    </form><h4>Enrollments</h4>{enrollments.length ? <ul>{enrollments.map(row => <li key={row.id}>{row.student?.institutionalId} · {row.student?.displayName} — Semester {row.division.semester}, {row.division.name} ({row.academicYear})</li>)}</ul> : <p className="muted">No enrollments yet.</p>}</>}
    {canAllocate && <><h3>Assign a teacher</h3><form className="account-form" onSubmit={event => submit(event, '/api/academics/allocations', allocation)}>
      <label>Teacher<select required value={allocation.teacherId} onChange={event => setAllocation({ ...allocation, teacherId: event.target.value })}><option value="">Select teacher</option>{people.filter(p => p.role === 'TEACHER' || p.role === 'HOD').map(p => <option key={p.id} value={p.id}>{p.institutionalId} · {p.displayName}</option>)}</select></label>
      <label>Subject<select required value={allocation.subjectId} onChange={event => setAllocation({ ...allocation, subjectId: event.target.value })}><option value="">Select subject</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}</select></label>
      <label>Division<select required value={allocation.divisionId} onChange={event => setAllocation({ ...allocation, divisionId: event.target.value })}><option value="">Select division</option>{divisionOptions}</select></label>
      <label>Academic year<input required pattern="[0-9]{4}-[0-9]{4}" placeholder="2026-2027" value={allocation.academicYear} onChange={event => setAllocation({ ...allocation, academicYear: event.target.value })}/></label><button>Assign teacher</button>
    </form><h4>Teaching assignments</h4>{allocations.length ? <ul>{allocations.map(row => <li key={row.id}>{row.teacher?.displayName} — {row.subject?.code}, Semester {row.division.semester}, {row.division.name} ({row.academicYear})</li>)}</ul> : <p className="muted">No assignments yet.</p>}</>}
  </section>;
}
