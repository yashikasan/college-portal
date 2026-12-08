import { useEffect, useState } from 'react';
type Api = (path: string, options?: RequestInit) => Promise<any>;
type Application = { id: string; status: string; student: { displayName: string; institutionalId: string } };
type Opportunity = { id: string; title: string; company: string; description: string; minimumCgpa: number; minimumSemester: number; graduationYear: number | null; maximumBacklogs: number | null; deadline: string; applications: Application[] };
type Student = { id: string; displayName: string; institutionalId: string; role: string };

export function Placements({ role, api }: { role: string; api: Api }) {
  const staff = role === 'MANAGEMENT' || role === 'SUPER_ADMIN';
  const visible = staff || role === 'STUDENT';
  const [items, setItems] = useState<Opportunity[]>([]);
  const [form, setForm] = useState({ title: '', company: '', description: '', minimumCgpa: 0, minimumSemester: 1, deadline: '' });
  const [error, setError] = useState(''); const [message, setMessage] = useState('');
  const [resume, setResume] = useState<{ fileName: string } | null>(null);
  const [students, setStudents] = useState<Student[]>([]); const [studentId, setStudentId] = useState(''); const [graduationYear, setGraduationYear] = useState('');
  const [requiredYear, setRequiredYear] = useState(''); const [maxBacklogs, setMaxBacklogs] = useState('');
  async function refresh() { setItems((await api('/api/placements/opportunities')).opportunities); }
  useEffect(() => { if (visible) refresh().catch(cause => setError(cause.message)); if (role === 'STUDENT') api('/api/placements/resume').then(data => setResume(data.resume)).catch(cause => setError(cause.message)); if (staff) api('/api/academics/people').then(data => setStudents(data.people.filter((person: Student) => person.role === 'STUDENT'))).catch(cause => setError(cause.message)); }, [role]);
  if (!visible) return null;
  async function send(path: string, method: string, body: object) {
    setError(''); setMessage('');
    try { await api(path, { method, body: JSON.stringify(body) }); await refresh(); setMessage('Saved successfully.'); }
    catch (cause) { setError((cause as Error).message); }
  }
  async function upload(file: File | undefined) {
    if (!file) return;
    setError(''); setMessage('');
    try {
      const response = await fetch(`https://campuscore-api1.onrender.com/api/placements/resume?${new URLSearchParams({ fileName: file.name })}`, { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/pdf' }, body: file });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || 'Upload failed'); }
      setResume((await response.json()).resume); setMessage('Resume saved.');
    } catch (cause) { setError((cause as Error).message); }
  }
  return <section className="panel"><p className="eyebrow">PLACEMENTS</p><h2>Opportunities</h2>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    {!staff && <><label>Upload or replace resume (PDF, up to 10 MB)<input type="file" accept="application/pdf,.pdf" onChange={event => void upload(event.target.files?.[0])}/></label>{resume && <p>Current resume: <a href="https://campuscore-api1.onrender.com/api/placements/resume/file">{resume.fileName}</a></p>}</>}
    {staff && <><form className="account-form" onSubmit={event => { event.preventDefault(); void send(`/api/placements/students/${encodeURIComponent(studentId)}/graduation-year`, 'PATCH', { graduationYear: Number(graduationYear) }); }}><label>Student<select required value={studentId} onChange={event => setStudentId(event.target.value)}><option value="">Select student</option>{students.map(student => <option key={student.id} value={student.id}>{student.institutionalId} · {student.displayName}</option>)}</select></label><label>Graduation year<input type="number" min="2000" max="2200" required value={graduationYear} onChange={event => setGraduationYear(event.target.value)}/></label><button>Save graduation year</button></form><form className="account-form" onSubmit={event => { event.preventDefault(); void send('/api/placements/opportunities', 'POST', { ...form, graduationYear: requiredYear ? Number(requiredYear) : null, maximumBacklogs: maxBacklogs === '' ? null : Number(maxBacklogs), deadline: new Date(form.deadline).toISOString() }); }}>
      <label>Company<input required value={form.company} onChange={event => setForm({ ...form, company: event.target.value })}/></label><label>Role<input required value={form.title} onChange={event => setForm({ ...form, title: event.target.value })}/></label><label>Description<textarea required value={form.description} onChange={event => setForm({ ...form, description: event.target.value })}/></label><label>Minimum CGPA<input type="number" min="0" max="10" step="0.01" required value={form.minimumCgpa} onChange={event => setForm({ ...form, minimumCgpa: Number(event.target.value) })}/></label><label>Completed semesters<input type="number" min="1" max="8" required value={form.minimumSemester} onChange={event => setForm({ ...form, minimumSemester: Number(event.target.value) })}/></label><label>Deadline<input type="datetime-local" required value={form.deadline} onChange={event => setForm({ ...form, deadline: event.target.value })}/></label><button>Publish opportunity</button>
      <label>Eligible graduation year (optional)<input type="number" min="2000" max="2200" value={requiredYear} onChange={event => setRequiredYear(event.target.value)}/></label><label>Maximum backlogs (optional)<input type="number" min="0" max="100" value={maxBacklogs} onChange={event => setMaxBacklogs(event.target.value)}/></label>
    </form></>}
    {items.length ? items.map(item => <article key={item.id}><h3>{item.title} · {item.company}</h3><p>{item.description}</p><p className="muted">Minimum CGPA {item.minimumCgpa} · {item.minimumSemester} completed semesters · Apply by {new Date(item.deadline).toLocaleString()}</p>
      <p className="muted">{item.graduationYear !== null && `Graduation year ${item.graduationYear} · `}{item.maximumBacklogs !== null && `Maximum backlogs ${item.maximumBacklogs}`}</p>{staff ? <ul>{item.applications.map(application => <li key={application.id}>{application.student.institutionalId} · {application.student.displayName} <a href={`https://campuscore-api1.onrender.com/api/placements/applications/${application.id}/resume`}>Download resume</a> <select aria-label="Application status" value={application.status} onChange={event => void send(`/api/placements/applications/${application.id}`, 'PATCH', { status: event.target.value })}><option>APPLIED</option><option>SHORTLISTED</option><option>SELECTED</option><option>REJECTED</option></select></li>)}</ul> : item.applications.length ? <p>Application: {item.applications[0].status.toLowerCase()}</p> : <button type="button" onClick={() => void send(`/api/placements/opportunities/${item.id}/apply`, 'POST', {})}>Apply</button>}
    </article>) : <p className="muted">No opportunities yet.</p>}
  </section>;
}
