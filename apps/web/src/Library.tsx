import { useEffect, useState } from 'react';
type Api = (path: string, options?: RequestInit) => Promise<any>;
type Copy = { id: string; accessionNumber: string; available: boolean };
type Book = { id: string; title: string; author: string; isbn: string | null; copies: Copy[] };
type Person = { id: string; displayName: string; institutionalId: string; role: string };
type Loan = { id: string; dueAt: string; returnedAt: string | null; overdue: boolean; overdueDays: number; finePaise: number; student: Person; copy: Copy & { book: Book } };
type Reservation = { id: string; status: string; book: { title: string }; student: Person };

export function Library({ role, api }: { role: string; api: Api }) {
  const staff = role === 'MANAGEMENT' || role === 'SUPER_ADMIN';
  const [books, setBooks] = useState<Book[]>([]); const [loans, setLoans] = useState<Loan[]>([]); const [people, setPeople] = useState<Person[]>([]);
  const [book, setBook] = useState({ title: '', author: '', isbn: '' });
  const [copy, setCopy] = useState({ bookId: '', accessionNumber: '' });
  const [loan, setLoan] = useState({ copyId: '', studentId: '', dueAt: '' });
  const [reservations, setReservations] = useState<Reservation[]>([]); const [fine, setFine] = useState(0);
  const [notices, setNotices] = useState<{ overdue: { id: string; title: string; dueAt: string }[]; ready: { id: string; title: string }[] }>({ overdue: [], ready: [] });
  const [search, setSearch] = useState(''); const [error, setError] = useState(''); const [message, setMessage] = useState('');
  async function refresh() {
    const [b, l, p, r, policy, n] = await Promise.all([api('/api/library/books'), staff || role === 'STUDENT' ? api('/api/library/loans') : Promise.resolve({ loans: [] }), staff ? api('/api/academics/people') : Promise.resolve({ people: [] }), staff || role === 'STUDENT' ? api('/api/library/reservations') : Promise.resolve({ reservations: [] }), api('/api/library/policy'), role === 'STUDENT' ? api('/api/library/notices') : Promise.resolve({ overdue: [], ready: [] })]);
    setBooks(b.books); setLoans(l.loans); setPeople(p.people);
    setReservations(r.reservations); setFine(policy.fineDailyPaise); setNotices(n);
  }
  useEffect(() => { refresh().catch(cause => setError(cause.message)); }, [role]);
  async function send(path: string, body?: object) {
    setError(''); setMessage('');
    try { await api(path, { method: 'POST', body: JSON.stringify(body ?? {}) }); await refresh(); setMessage('Saved successfully.'); }
    catch (cause) { setError((cause as Error).message); }
  }
  async function savePolicy(event: React.FormEvent) {
    event.preventDefault(); setError(''); setMessage('');
    try { await api('/api/library/policy', { method: 'PUT', body: JSON.stringify({ fineDailyPaise: fine }) }); await refresh(); setMessage('Fine policy saved.'); }
    catch (cause) { setError((cause as Error).message); }
  }
  return <section className="panel"><p className="eyebrow">LIBRARY</p><h2>Catalogue and loans</h2>
    {role === 'STUDENT' && (notices.overdue.length > 0 || notices.ready.length > 0) && <div className="notice" role="status"><b>Library notices</b>{notices.overdue.map(item => <span key={item.id}>Overdue: {item.title}, due {new Date(item.dueAt).toLocaleDateString()}.</span>)}{notices.ready.map(item => <span key={item.id}>Reserved title available: {item.title}. Contact the library to collect it.</span>)}</div>}
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    {staff && <><form className="account-form" onSubmit={event => { event.preventDefault(); void send('/api/library/books', { ...book, isbn: book.isbn || undefined }); }}><h3>Add title</h3><label>Title<input required value={book.title} onChange={event => setBook({ ...book, title: event.target.value })}/></label><label>Author<input required value={book.author} onChange={event => setBook({ ...book, author: event.target.value })}/></label><label>ISBN (optional)<input value={book.isbn} onChange={event => setBook({ ...book, isbn: event.target.value })}/></label><button>Add title</button></form>
      <form className="account-form" onSubmit={event => { event.preventDefault(); void send('/api/library/copies', copy); }}><h3>Add copy</h3><label>Title<select required value={copy.bookId} onChange={event => setCopy({ ...copy, bookId: event.target.value })}><option value="">Select title</option>{books.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><label>Accession number<input required value={copy.accessionNumber} onChange={event => setCopy({ ...copy, accessionNumber: event.target.value })}/></label><button>Add copy</button></form>
      <form className="account-form" onSubmit={event => { event.preventDefault(); void send('/api/library/loans', { ...loan, dueAt: new Date(loan.dueAt).toISOString() }); }}><h3>Issue a copy</h3><label>Copy<select required value={loan.copyId} onChange={event => setLoan({ ...loan, copyId: event.target.value })}><option value="">Select copy</option>{books.flatMap(item => item.copies.filter(entry => entry.available).map(entry => <option key={entry.id} value={entry.id}>{item.title} · {entry.accessionNumber}</option>))}</select></label><label>Student<select required value={loan.studentId} onChange={event => setLoan({ ...loan, studentId: event.target.value })}><option value="">Select student</option>{people.filter(item => item.role === 'STUDENT').map(item => <option key={item.id} value={item.id}>{item.institutionalId} · {item.displayName}</option>)}</select></label><label>Due date<input required type="datetime-local" value={loan.dueAt} onChange={event => setLoan({ ...loan, dueAt: event.target.value })}/></label><button>Issue copy</button></form></>}
    {staff && <form className="account-form" onSubmit={savePolicy}><label>Daily overdue fine (paise)<input type="number" min="0" max="1000000" required value={fine} onChange={event => setFine(Number(event.target.value))}/></label><button>Save fine policy</button></form>}
    <label>Search catalogue<input value={search} onChange={event => setSearch(event.target.value)} /></label><ul>{books.filter(item => `${item.title} ${item.author} ${item.isbn ?? ''}`.toLowerCase().includes(search.toLowerCase())).map(item => <li key={item.id}>{item.title} · {item.author} — {item.copies.filter(entry => entry.available).length}/{item.copies.length} available {role === 'STUDENT' && <button type="button" onClick={() => void send('/api/library/reservations', { bookId: item.id })}>Reserve</button>}</li>)}</ul>
    {(staff || role === 'STUDENT') && <><h3>{staff ? 'Reservation queue' : 'My reservations'}</h3>{reservations.length ? <ul>{reservations.map(item => <li key={item.id}>{item.book.title}{staff && ` · ${item.student.displayName}`} · {item.status.toLowerCase()} {role === 'STUDENT' && item.status === 'WAITING' && <button type="button" onClick={() => void send(`/api/library/reservations/${item.id}/cancel`)}>Cancel</button>}</li>)}</ul> : <p className="muted">No reservations.</p>}<h3>{staff ? 'Loans' : 'My loans'}</h3>{loans.length ? <ul>{loans.map(item => <li key={item.id}>{item.copy.book.title} · {item.copy.accessionNumber}{staff && ` · ${item.student.displayName}`} · due {new Date(item.dueAt).toLocaleDateString()} · {item.returnedAt ? 'Returned' : item.overdue ? `Overdue by ${item.overdueDays} day(s)` : 'On loan'} · fine ₹{(item.finePaise / 100).toFixed(2)} {staff && !item.returnedAt && <button type="button" onClick={() => void send(`/api/library/loans/${item.id}/return`)}>Return</button>}</li>)}</ul> : <p className="muted">No loans yet.</p>}</>}
  </section>;
}
