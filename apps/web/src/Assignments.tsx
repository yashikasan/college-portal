import { useEffect, useState } from 'react';
type Api = (path: string, options?: RequestInit) => Promise<any>;
type Attachment = { id: string; fileName: string };
type Assignment = { id: string; title: string; instructions: string; dueAt: string; maximum: number; attachment: Attachment | null; allocation: { academicYear: string; subject: { code: string }; division: { name: string; semester: number } }; submissions: Submission[] };
type Submission = { id: string; answer: string; isLate: boolean; score: number | null; feedback: string | null; gradedAt: string | null; attachment: Attachment | null; student?: { displayName: string; institutionalId: string } };
type Allocation = { id: string; academicYear: string; subject: { code: string }; division: { name: string; semester: number } };

export function Assignments({ role, api }: { role: string; api: Api }) {
  const teacher = role === 'TEACHER' || role === 'HOD';
  const visible = teacher || role === 'STUDENT';
  const [items, setItems] = useState<Assignment[]>([]);
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [form, setForm] = useState({ allocationId: '', title: '', instructions: '', dueAt: '', maximum: 100 });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [scores, setScores] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  async function refresh() { setItems((await api('/api/assignments')).assignments); }
  useEffect(() => {
    if (!visible) return;
    refresh().catch(cause => setError(cause.message));
    if (teacher) api('/api/attendance/assignments').then(data => setAllocations(data.assignments)).catch(cause => setError(cause.message));
  }, [role]);
  if (!visible) return null;
  async function send(path: string, method: string, body: object) {
    setError(''); setMessage('');
    try { await api(path, { method, body: JSON.stringify(body) }); await refresh(); setMessage('Saved successfully.'); }
    catch (cause) { setError((cause as Error).message); }
  }
  async function upload(path: string, file: File | undefined) {
    if (!file) return;
    setError(''); setMessage('');
    try {
      const response = await fetch(`https://campuscore-api1.onrender.com${path}?${new URLSearchParams({ fileName: file.name })}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/pdf' }, body: file });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error || 'Upload failed'); }
      await refresh(); setMessage('Attachment uploaded.');
    } catch (cause) { setError((cause as Error).message); }
  }
  function download(attachment: Attachment) { return <a href={`https://campuscore-api1.onrender.com/api/assignments/attachments/${encodeURIComponent(attachment.id)}/file`}>{attachment.fileName}</a>; }
  return <section className="panel"><p className="eyebrow">LEARNING MANAGEMENT</p><h2>Assignments</h2>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    {teacher && <form className="account-form" onSubmit={event => { event.preventDefault(); void send('/api/assignments', 'POST', { ...form, dueAt: new Date(form.dueAt).toISOString() }); }}>
      <label>Class<select required value={form.allocationId} onChange={event => setForm({ ...form, allocationId: event.target.value })}><option value="">Select class</option>{allocations.map(item => <option key={item.id} value={item.id}>{item.subject.code} · Semester {item.division.semester} {item.division.name} · {item.academicYear}</option>)}</select></label>
      <label>Title<input required value={form.title} onChange={event => setForm({ ...form, title: event.target.value })}/></label><label>Instructions<textarea required value={form.instructions} onChange={event => setForm({ ...form, instructions: event.target.value })}/></label>
      <label>Deadline<input required type="datetime-local" value={form.dueAt} onChange={event => setForm({ ...form, dueAt: event.target.value })}/></label><label>Maximum marks<input type="number" min="1" max="1000" required value={form.maximum} onChange={event => setForm({ ...form, maximum: Number(event.target.value) })}/></label><button>Create assignment</button>
    </form>}
    {items.length ? items.map(item => <article key={item.id}><h3>{item.allocation.subject.code} · {item.title}</h3><p>{item.instructions}</p><p className="muted">Due {new Date(item.dueAt).toLocaleString()} · Maximum {item.maximum}</p>
      {item.attachment ? <p>Assignment attachment: {download(item.attachment)}</p> : teacher && <label>Add PDF attachment (up to 10 MB)<input type="file" accept="application/pdf,.pdf" onChange={event => void upload(`/api/assignments/${item.id}/attachment`, event.target.files?.[0])}/></label>}
      {item.submissions.map(submission => <div key={`file-${submission.id}`}>{submission.attachment ? <p>Submission attachment: {download(submission.attachment)}</p> : !teacher && !submission.gradedAt && <label>Add submission PDF (up to 10 MB)<input type="file" accept="application/pdf,.pdf" onChange={event => void upload(`/api/assignments/submissions/${submission.id}/attachment`, event.target.files?.[0])}/></label>}</div>)}
      {teacher ? item.submissions.length ? item.submissions.map(submission => <form key={submission.id} className="account-form" onSubmit={event => { event.preventDefault(); void send(`/api/assignments/submissions/${submission.id}/grade`, 'PATCH', { score: Number(scores[submission.id] ?? submission.score), feedback: feedback[submission.id] ?? submission.feedback ?? '' }); }}><p>{submission.student?.institutionalId} · {submission.student?.displayName}{submission.isLate && ' · Late'}</p><p>{submission.answer}</p><label>Score<input type="number" min="0" max={item.maximum} required value={scores[submission.id] ?? submission.score ?? ''} onChange={event => setScores({ ...scores, [submission.id]: event.target.value })}/></label><label>Feedback<textarea value={feedback[submission.id] ?? submission.feedback ?? ''} onChange={event => setFeedback({ ...feedback, [submission.id]: event.target.value })}/></label><button>Save feedback</button></form>) : <p className="muted">No submissions yet.</p> : item.submissions.length ? <p>Submitted{item.submissions[0].isLate && ' late'}{item.submissions[0].score !== null && ` · ${item.submissions[0].score} / ${item.maximum} · ${item.submissions[0].feedback || ''}`}</p> : <form className="account-form" onSubmit={event => { event.preventDefault(); void send(`/api/assignments/${item.id}/submissions`, 'POST', { answer: answers[item.id] }); }}><label>Your answer<textarea required value={answers[item.id] ?? ''} onChange={event => setAnswers({ ...answers, [item.id]: event.target.value })}/></label><button>Submit answer</button></form>}
    </article>) : <p className="muted">No assignments available.</p>}
  </section>;
}
