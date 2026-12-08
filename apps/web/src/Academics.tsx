import { useEffect, useState } from 'react';

type Unit = { id: string; number: number; title: string };
type Subject = { id: string; code: string; name: string; semester: number; credits: number; units: Unit[] };
type Props = { role: string; api: (path: string, options?: RequestInit) => Promise<any> };

export function Academics({ role, api }: Props) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [error, setError] = useState('');
  const [subject, setSubject] = useState({ code: '', name: '', semester: 1, credits: 4 });
  const [unit, setUnit] = useState({ subjectId: '', number: 1, title: '' });
  const [editing, setEditing] = useState<Subject | null>(null);
  const [editingUnit, setEditingUnit] = useState<(Unit & { subjectId: string }) | null>(null);
  const canEdit = role === 'HOD' || role === 'SUPER_ADMIN';

  async function refresh() {
    try { setSubjects((await api('/api/academics/subjects')).subjects); }
    catch (cause) { setError((cause as Error).message); }
  }
  useEffect(() => { void refresh(); }, []);

  async function createSubject(event: React.FormEvent) {
    event.preventDefault();
    try {
      await api('/api/academics/subjects', { method: 'POST', body: JSON.stringify(subject) });
      setSubject({ code: '', name: '', semester: 1, credits: 4 });
      setError('');
      await refresh();
    } catch (cause) { setError((cause as Error).message); }
  }
  async function createUnit(event: React.FormEvent) {
    event.preventDefault();
    try {
      await api(`/api/academics/subjects/${encodeURIComponent(unit.subjectId)}/units`, { method: 'POST', body: JSON.stringify({ number: unit.number, title: unit.title }) });
      setUnit({ subjectId: unit.subjectId, number: unit.number + 1, title: '' });
      setError('');
      await refresh();
    } catch (cause) { setError((cause as Error).message); }
  }
  async function saveSubject(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    try {
      const { code, name, semester, credits } = editing;
      await api(`/api/academics/subjects/${encodeURIComponent(editing.id)}`, { method: 'PATCH', body: JSON.stringify({ code, name, semester, credits }) });
      setEditing(null);
      setError('');
      await refresh();
    } catch (cause) { setError((cause as Error).message); }
  }
  async function saveUnit(event: React.FormEvent) {
    event.preventDefault();
    if (!editingUnit) return;
    try {
      await api(`/api/academics/subjects/${encodeURIComponent(editingUnit.subjectId)}/units/${encodeURIComponent(editingUnit.id)}`, {
        method: 'PATCH', body: JSON.stringify({ number: editingUnit.number, title: editingUnit.title }),
      });
      setEditingUnit(null);
      setError('');
      await refresh();
    } catch (cause) { setError((cause as Error).message); }
  }
  return <section className="panel">
    <p className="eyebrow">ACADEMICS</p><h2>Subjects and units</h2>
    {error && <p className="error" role="alert">{error}</p>}
    {canEdit && <>
      <form className="account-form" onSubmit={createSubject}>
        <label>Subject code<input required value={subject.code} onChange={e => setSubject({ ...subject, code: e.target.value })}/></label>
        <label>Subject name<input required value={subject.name} onChange={e => setSubject({ ...subject, name: e.target.value })}/></label>
        <label>Semester<input type="number" min="1" max="8" required value={subject.semester} onChange={e => setSubject({ ...subject, semester: Number(e.target.value) })}/></label>
        <label>Credits<input type="number" min="0" max="30" required value={subject.credits} onChange={e => setSubject({ ...subject, credits: Number(e.target.value) })}/></label>
        <button>Add subject</button>
      </form>
      <form className="account-form" onSubmit={createUnit}>
        <label>Subject<select required value={unit.subjectId} onChange={e => setUnit({ ...unit, subjectId: e.target.value })}><option value="">Select a subject</option>{subjects.map(item => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></label>
        <label>Unit number<input type="number" min="1" max="100" required value={unit.number} onChange={e => setUnit({ ...unit, number: Number(e.target.value) })}/></label>
        <label>Unit title<input required value={unit.title} onChange={e => setUnit({ ...unit, title: e.target.value })}/></label>
        <button>Add unit</button>
      </form>
    </>}
    {editing && <form className="account-form" onSubmit={saveSubject}>
      <label>Subject code<input required value={editing.code} onChange={e => setEditing({ ...editing, code: e.target.value })}/></label>
      <label>Subject name<input required value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })}/></label>
      <label>Semester<input type="number" min="1" max="8" required value={editing.semester} onChange={e => setEditing({ ...editing, semester: Number(e.target.value) })}/></label>
      <label>Credits<input type="number" min="0" max="30" required value={editing.credits} onChange={e => setEditing({ ...editing, credits: Number(e.target.value) })}/></label>
      <button>Save subject</button><button type="button" onClick={() => setEditing(null)}>Cancel</button>
    </form>}
    {editingUnit && <form className="account-form" onSubmit={saveUnit}>
      <label>Unit number<input type="number" min="1" max="100" required value={editingUnit.number} onChange={e => setEditingUnit({ ...editingUnit, number: Number(e.target.value) })}/></label>
      <label>Unit title<input required value={editingUnit.title} onChange={e => setEditingUnit({ ...editingUnit, title: e.target.value })}/></label>
      <button>Save unit</button><button type="button" onClick={() => setEditingUnit(null)}>Cancel</button>
    </form>}
    {subjects.length === 0 ? <p className="muted">No subjects have been added yet.</p> : subjects.map(item => <article key={item.id}>
      <h3>{item.code} · {item.name}</h3><p className="muted">Semester {item.semester} · {item.credits} credits</p>
      {canEdit && <button type="button" onClick={() => setEditing(item)}>Edit subject</button>}
      {item.units.length > 0 && <ul>{item.units.map(entry => <li key={entry.id}>Unit {entry.number} · {entry.title} {canEdit && <button type="button" onClick={() => setEditingUnit({ ...entry, subjectId: item.id })}>Edit unit</button>}</li>)}</ul>}
    </article>)}
  </section>;
}
