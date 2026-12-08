import { API_BASE } from './apiBase';
import { useEffect, useState } from 'react';

type Api = (path: string, options?: RequestInit) => Promise<any>;
type Assignment = { id: string; academicYear: string; subject: { id: string; code: string }; division: { name: string; semester: number } };
type Subject = { id: string; units: { id: string; number: number; title: string }[] };
type Material = { id: string; title: string; fileName: string; unit: { number: number; title: string }; allocation: { academicYear: string; subject: { code: string; name: string }; division: { name: string; semester: number } } };

export function Materials({ role, api }: { role: string; api: Api }) {
  const teacher = role === 'TEACHER' || role === 'HOD';
  const [items, setItems] = useState<Material[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [allocationId, setAllocationId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const visible = teacher || role === 'STUDENT';
  async function refresh() { setItems((await api('/api/materials')).materials); }
  useEffect(() => {
    if (!visible) return;
    refresh().catch(cause => setError(cause.message));
    if (teacher) Promise.all([api('/api/attendance/assignments'), api('/api/academics/subjects')]).then(([a, s]) => { setAssignments(a.assignments); setSubjects(s.subjects); }).catch(cause => setError(cause.message));
  }, [role]);
  if (!visible) return null;
  const assignment = assignments.find(item => item.id === allocationId);
  const units = subjects.find(item => item.id === assignment?.subject.id)?.units ?? [];
  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setMessage('');
    const form = event.currentTarget;
    if (!file) return;
    try {
      const params = new URLSearchParams({ allocationId, unitId, title, fileName: file.name });
      const response = await fetch(`${API_BASE}/api/materials?${params}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/pdf' }, body: file });
      if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.error || 'Upload failed'); }
      form.reset(); setFile(null); setTitle(''); setMessage('Material uploaded.'); await refresh();
    } catch (cause) { setError((cause as Error).message); }
  }
  return <section className="panel"><p className="eyebrow">LEARNING MATERIALS</p><h2>Unit resources</h2>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    {teacher && assignments.length === 0 && <p className="muted">Ask the HOD or super admin to assign you a class before uploading materials.</p>}
    {teacher && allocationId && units.length === 0 && <p className="muted">This subject has no units yet. Ask the HOD or super admin to add a unit under Academics.</p>}
    {teacher && <form className="account-form" onSubmit={upload}>
      <label>Class<select required value={allocationId} onChange={event => { setAllocationId(event.target.value); setUnitId(''); }}><option value="">Select class</option>{assignments.map(item => <option key={item.id} value={item.id}>{item.subject.code} · Semester {item.division.semester} {item.division.name} · {item.academicYear}</option>)}</select></label>
      <label>Unit<select required value={unitId} onChange={event => setUnitId(event.target.value)}><option value="">Select unit</option>{units.map(unit => <option key={unit.id} value={unit.id}>{unit.number} · {unit.title}</option>)}</select></label>
      <label>Title<input required minLength={2} maxLength={120} value={title} onChange={event => setTitle(event.target.value)}/></label>
      <label>PDF file (up to 10 MB)<input required type="file" accept="application/pdf,.pdf" onChange={event => setFile(event.target.files?.[0] ?? null)}/></label><button>Upload PDF</button>
    </form>}
    {items.length ? <ul>{items.map(item => <li key={item.id}>{item.allocation.subject.code} · Unit {item.unit.number} · {item.title} ({item.allocation.academicYear}) — <a href={`${API_BASE}/api/materials/${encodeURIComponent(item.id)}/file`}>{item.fileName}</a></li>)}</ul> : <p className="muted">No materials available.</p>}
  </section>;
}
