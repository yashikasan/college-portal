import { useEffect, useState } from 'react';
type Api = (path: string, options?: RequestInit) => Promise<any>;
type Student = { displayName: string; institutionalId: string };
type Room = { id: string; building: string; roomNumber: string; capacity: number; allocations: { id: string }[] };
type Application = { id: string; status: string; note: string; student: Student };
type Allocation = { id: string; endedAt: string | null; room: Room; student: Student };
type HostelRequest = { id: string; kind: string; description: string; status: string; response: string | null; student: Student; allocation: { room: Room } };

export function Hostel({ role, api }: { role: string; api: Api }) {
  const staff = role === 'MANAGEMENT' || role === 'SUPER_ADMIN';
  const visible = staff || role === 'STUDENT';
  const [rooms, setRooms] = useState<Room[]>([]); const [applications, setApplications] = useState<Application[]>([]); const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [room, setRoom] = useState({ building: '', roomNumber: '', capacity: 2 }); const [note, setNote] = useState(''); const [selected, setSelected] = useState<Record<string, string>>({});
  const [requests, setRequests] = useState<HostelRequest[]>([]); const [request, setRequest] = useState({ kind: 'MAINTENANCE', description: '' }); const [responses, setResponses] = useState<Record<string, string>>({});
  const [feePolicy, setFeePolicy] = useState({ amountPaise: 0, dueDays: 30 });
  const [error, setError] = useState(''); const [message, setMessage] = useState('');
  async function refresh() {
    const [a, b, r, q, p] = await Promise.all([api('/api/hostel/applications'), api('/api/hostel/allocations'), staff ? api('/api/hostel/rooms') : Promise.resolve({ rooms: [] }), api('/api/hostel/requests'), staff ? api('/api/hostel/fee-policy') : Promise.resolve({ policy: null })]);
    setApplications(a.applications); setAllocations(b.allocations); setRooms(r.rooms); setRequests(q.requests); if (p.policy) setFeePolicy(p.policy);
  }
  useEffect(() => { if (visible) refresh().catch(cause => setError(cause.message)); }, [role]);
  if (!visible) return null;
  async function send(path: string, body: object = {}) {
    setError(''); setMessage('');
    try { await api(path, { method: 'POST', body: JSON.stringify(body) }); await refresh(); setMessage('Saved successfully.'); }
    catch (cause) { setError((cause as Error).message); }
  }
  async function savePolicy(event: React.FormEvent) {
    event.preventDefault(); setError(''); setMessage('');
    try { await api('/api/hostel/fee-policy', { method: 'PUT', body: JSON.stringify(feePolicy) }); await refresh(); setMessage('Hostel fee policy saved.'); }
    catch (cause) { setError((cause as Error).message); }
  }
  return <section className="panel"><p className="eyebrow">HOSTEL</p><h2>Accommodation</h2>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    {staff && <form className="account-form" onSubmit={savePolicy}><h3>Automatic allocation fee</h3><label>Amount (paise; 0 disables)<input type="number" min="0" max="100000000" required value={feePolicy.amountPaise} onChange={event => setFeePolicy({ ...feePolicy, amountPaise: Number(event.target.value) })}/></label><label>Days until due<input type="number" min="1" max="365" required value={feePolicy.dueDays} onChange={event => setFeePolicy({ ...feePolicy, dueDays: Number(event.target.value) })}/></label><button>Save fee policy</button></form>}
    {staff ? <><form className="account-form" onSubmit={event => { event.preventDefault(); void send('/api/hostel/rooms', room); }}><h3>Add room</h3><label>Building<input required value={room.building} onChange={event => setRoom({ ...room, building: event.target.value })}/></label><label>Room number<input required value={room.roomNumber} onChange={event => setRoom({ ...room, roomNumber: event.target.value })}/></label><label>Capacity<input required type="number" min="1" max="20" value={room.capacity} onChange={event => setRoom({ ...room, capacity: Number(event.target.value) })}/></label><button>Add room</button></form><h3>Rooms</h3><ul>{rooms.map(item => <li key={item.id}>{item.building} · {item.roomNumber} — {item.allocations.length}/{item.capacity} occupied</li>)}</ul></> : <form className="account-form" onSubmit={event => { event.preventDefault(); void send('/api/hostel/applications', { note }); }}><label>Application note (optional)<textarea maxLength={1000} value={note} onChange={event => setNote(event.target.value)}/></label><button>Apply for accommodation</button></form>}
    <h3>Applications</h3>{applications.length ? <ul>{applications.map(item => <li key={item.id}>{staff && `${item.student.institutionalId} · ${item.student.displayName} · `}{item.status.toLowerCase()}{item.note && ` · ${item.note}`} {staff && item.status === 'PENDING' && <><select value={selected[item.id] ?? ''} onChange={event => setSelected({ ...selected, [item.id]: event.target.value })}><option value="">Select room</option>{rooms.filter(entry => entry.allocations.length < entry.capacity).map(entry => <option key={entry.id} value={entry.id}>{entry.building} · {entry.roomNumber}</option>)}</select> <button type="button" disabled={!selected[item.id]} onClick={() => void send(`/api/hostel/applications/${item.id}/allocate`, { roomId: selected[item.id] })}>Allocate</button> <button type="button" onClick={() => void send(`/api/hostel/applications/${item.id}/reject`)}>Reject</button></>}</li>)}</ul> : <p className="muted">No applications yet.</p>}
    <h3>{staff ? 'Allocations' : 'My allocation'}</h3>{allocations.length ? <ul>{allocations.map(item => <li key={item.id}>{staff && `${item.student.displayName} · `}{item.room.building} · {item.room.roomNumber} · {item.endedAt ? 'Ended' : 'Active'} {staff && !item.endedAt && <button type="button" onClick={() => void send(`/api/hostel/allocations/${item.id}/end`)}>End allocation</button>}</li>)}</ul> : <p className="muted">No allocations yet.</p>}
    <h3>Maintenance and room change requests</h3>{!staff && <form className="account-form" onSubmit={event => { event.preventDefault(); void send('/api/hostel/requests', request); }}><label>Request type<select value={request.kind} onChange={event => setRequest({ ...request, kind: event.target.value })}><option value="MAINTENANCE">Maintenance</option><option value="ROOM_CHANGE">Room change</option></select></label><label>Details<textarea required minLength={5} maxLength={2000} value={request.description} onChange={event => setRequest({ ...request, description: event.target.value })}/></label><button>Submit request</button></form>}
    {requests.length ? <ul>{requests.map(item => <li key={item.id}>{staff && `${item.student.displayName} · `}{item.allocation.room.building} {item.allocation.room.roomNumber} · {item.kind.replace('_', ' ').toLowerCase()} · {item.status.toLowerCase()} — {item.description}{item.response && ` · Response: ${item.response}`} {staff && item.status === 'OPEN' && <><label>Response<input value={responses[item.id] ?? ''} onChange={event => setResponses({ ...responses, [item.id]: event.target.value })}/></label>{item.kind === 'ROOM_CHANGE' ? <><select value={selected[item.id] ?? ''} onChange={event => setSelected({ ...selected, [item.id]: event.target.value })}><option value="">Select destination</option>{rooms.filter(room => room.id !== item.allocation.room.id && room.allocations.length < room.capacity).map(room => <option key={room.id} value={room.id}>{room.building} · {room.roomNumber}</option>)}</select> <button type="button" disabled={!responses[item.id]?.trim() || !selected[item.id]} onClick={() => void send(`/api/hostel/requests/${item.id}/move`, { roomId: selected[item.id], response: responses[item.id] })}>Move student</button></> : <button type="button" disabled={!responses[item.id]?.trim()} onClick={() => void send(`/api/hostel/requests/${item.id}/review`, { status: 'RESOLVED', response: responses[item.id] })}>Resolve</button>} <button type="button" disabled={!responses[item.id]?.trim()} onClick={() => void send(`/api/hostel/requests/${item.id}/review`, { status: 'REJECTED', response: responses[item.id] })}>Reject</button></>}</li>)}</ul> : <p className="muted">No requests yet.</p>}
  </section>;
}
