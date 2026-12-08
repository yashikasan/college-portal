import { useEffect, useState } from 'react';
type Api = (path: string, options?: RequestInit) => Promise<any>;
type Student = { id: string; displayName: string; institutionalId: string; role: string };
type Invoice = { id: string; category: string; description: string; amountPaise: number; dueAt: string; status: string; student: Student };

export function Fees({ role, api }: { role: string; api: Api }) {
  const staff = role === 'MANAGEMENT' || role === 'SUPER_ADMIN';
  const visible = staff || role === 'STUDENT';
  const [invoices, setInvoices] = useState<Invoice[]>([]); const [students, setStudents] = useState<Student[]>([]);
  const [form, setForm] = useState({ studentId: '', category: 'HOSTEL', description: '', amountPaise: 0, dueAt: '' });
  const [error, setError] = useState(''); const [message, setMessage] = useState('');
  async function refresh() {
    const [invoicesResult, people] = await Promise.all([api('/api/fees/invoices'), staff ? api('/api/academics/people') : Promise.resolve({ people: [] })]);
    setInvoices(invoicesResult.invoices); setStudents(people.people.filter((person: Student) => person.role === 'STUDENT'));
  }
  useEffect(() => { if (visible) refresh().catch(cause => setError(cause.message)); }, [role]);
  if (!visible) return null;
  async function send(path: string, body: object) {
    setError(''); setMessage('');
    try { await api(path, { method: 'POST', body: JSON.stringify(body) }); await refresh(); setMessage('Saved successfully.'); }
    catch (cause) { setError((cause as Error).message); }
  }
  return <section className="panel"><p className="eyebrow">FEES</p><h2>{staff ? 'Fee invoices' : 'My fees'}</h2>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    {staff && <form className="account-form" onSubmit={event => { event.preventDefault(); void send('/api/fees/invoices', { ...form, dueAt: new Date(form.dueAt).toISOString() }); }}>
      <label>Student<select required value={form.studentId} onChange={event => setForm({ ...form, studentId: event.target.value })}><option value="">Select student</option>{students.map(student => <option key={student.id} value={student.id}>{student.institutionalId} · {student.displayName}</option>)}</select></label>
      <label>Category<select value={form.category} onChange={event => setForm({ ...form, category: event.target.value })}><option>HOSTEL</option><option>TUITION</option><option>LIBRARY</option><option>OTHER</option></select></label>
      <label>Description<input required minLength={2} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })}/></label><label>Amount (paise)<input type="number" min="1" max="100000000" required value={form.amountPaise} onChange={event => setForm({ ...form, amountPaise: Number(event.target.value) })}/></label><label>Due date<input type="datetime-local" required value={form.dueAt} onChange={event => setForm({ ...form, dueAt: event.target.value })}/></label><button>Create invoice</button>
    </form>}
    {invoices.length ? <ul>{invoices.map(invoice => <li key={invoice.id}>{staff && `${invoice.student.institutionalId} · ${invoice.student.displayName} · `}{invoice.category} · {invoice.description} · ₹{(invoice.amountPaise / 100).toFixed(2)} · due {new Date(invoice.dueAt).toLocaleDateString()} · {invoice.status.toLowerCase()} {staff && invoice.status === 'OPEN' && <button type="button" onClick={() => void send(`/api/fees/invoices/${invoice.id}/cancel`, {})}>Cancel invoice</button>}</li>)}</ul> : <p className="muted">No invoices yet.</p>}
    <p className="muted">Online payment is not yet available.</p>
  </section>;
}
