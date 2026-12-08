import { API_BASE } from './apiBase';
import { useEffect, useState } from 'react';

type Api = (path: string, options?: RequestInit) => Promise<any>;
type Enrollment = { id: string; academicYear: string; student: { displayName: string; institutionalId: string }; division: { name: string; semester: number } };
type Course = { code: string; credits: number; score: number; maximum: number; grade: string; points: number };
type Sheet = { id: string; academicYear: string; semester: number; sgpa: number; totalCredits: number; courses: Course[] };

export function Marksheets({ role, api }: { role: string; api: Api }) {
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [selected, setSelected] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [cgpa, setCgpa] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (role === 'HOD') api('/api/academics/enrollments').then(data => setEnrollments(data.enrollments)).catch(cause => setError(cause.message));
    if (role === 'STUDENT') api('/api/results/marksheets/mine').then(data => { setSheets(data.marksheets); setCgpa(data.cgpa); }).catch(cause => setError(cause.message));
  }, [role]);
  if (role !== 'HOD' && role !== 'STUDENT') return null;
  async function issue(event: React.FormEvent) {
    event.preventDefault(); setError(''); setMessage('');
    try { await api('/api/results/marksheets', { method: 'POST', body: JSON.stringify({ enrollmentId: selected, confirmComplete: confirmed }) }); setMessage('Marksheet issued.'); setConfirmed(false); }
    catch (cause) { setError((cause as Error).message); }
  }
  return <section className="panel"><p className="eyebrow">RESULTS</p><h2>Marksheets</h2>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    {role === 'HOD' ? <form className="account-form" onSubmit={issue}>
      <label>Student enrollment<select required value={selected} onChange={event => setSelected(event.target.value)}><option value="">Select enrollment</option>{enrollments.map(item => <option key={item.id} value={item.id}>{item.student.institutionalId} · {item.student.displayName} · Semester {item.division.semester} {item.division.name} · {item.academicYear}</option>)}</select></label>
      <label><input type="checkbox" required checked={confirmed} onChange={event => setConfirmed(event.target.checked)}/> I confirm all required assessments have been published.</label><button>Issue marksheet</button>
    </form> : sheets.length ? <><p>CGPA: {cgpa === null ? 'Unavailable until all preceding semesters are issued' : cgpa.toFixed(2)}</p>{sheets.map(sheet => <article key={sheet.id}><h3>Semester {sheet.semester} · {sheet.academicYear}</h3><p>SGPA {sheet.sgpa.toFixed(2)} · {sheet.totalCredits} credits</p><ul>{sheet.courses.map(course => <li key={course.code}>{course.code} · {course.score}/{course.maximum} · {course.grade} ({course.points} points) · {course.credits} credits</li>)}</ul><a href={`${API_BASE}/api/results/marksheets/${encodeURIComponent(sheet.id)}/pdf`}>Download PDF</a></article>)}</> : <p className="muted">No marksheets have been issued yet.</p>}
  </section>;
}
