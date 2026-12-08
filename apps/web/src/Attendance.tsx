import { useEffect, useState } from 'react';

type Api = (path: string, options?: RequestInit) => Promise<any>;
type Assignment = { id: string; academicYear: string; subject: { code: string; name: string }; division: { name: string; semester: number } };
type Student = { id: string; displayName: string; institutionalId: string };
type RecordEntry = { id: string; status: string; session: { date: string; period: number; allocation: { subject: { code: string; name: string } } } };
type ReportEntry = { id: string; status: string; student: Student; session: { date: string; period: number } };
type Correction = { id: string; requesterId: string; status: string; reason: string; originalStatus: string; requestedStatus: string; requester: { displayName: string }; record: { student: Student; session: { date: string; allocation: { subject: { code: string } } } } };
type Summary = { subject: { id: string; code: string; name: string }; academicYear: string; month: string; total: number; present: number; absent: number; late: number };
type StaffSummary = Summary & { student: Student; division: { id: string; name: string; semester: number }; teacher: string };

export function Attendance({ role, api }: { role: string; api: Api }) {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selected, setSelected] = useState('');
  const [students, setStudents] = useState<Student[]>([]);
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [records, setRecords] = useState<RecordEntry[]>([]);
  const [summaries, setSummaries] = useState<Summary[]>([]);
  const [staffReport, setStaffReport] = useState<StaffSummary[]>([]);
  const [reportMonth, setReportMonth] = useState('');
  const [report, setReport] = useState<ReportEntry[]>([]);
  const [corrections, setCorrections] = useState<Correction[]>([]);
  const [correction, setCorrection] = useState({ recordId: '', requestedStatus: 'ABSENT', reason: '' });
  const [date, setDate] = useState('');
  const [period, setPeriod] = useState(1);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const teacher = role === 'TEACHER' || role === 'HOD';
  useEffect(() => {
    if (teacher) {
      api('/api/attendance/assignments').then(data => setAssignments(data.assignments)).catch(cause => setError(cause.message));
      api('/api/attendance/corrections').then(data => setCorrections(data.corrections)).catch(cause => setError(cause.message));
      api('/api/attendance/reports').then(data => setStaffReport(data.reports)).catch(cause => setError(cause.message));
    }
    if (role === 'STUDENT') api('/api/attendance/mine').then(data => { setRecords(data.records); setSummaries(data.summaries); }).catch(cause => setError(cause.message));
  }, [role]);
  async function selectAssignment(id: string) {
    setSelected(id); setStudents([]); setStatuses({}); setReport([]); setError('');
    if (!id) return;
    try {
      const data = await api(`/api/attendance/assignments/${encodeURIComponent(id)}/students`);
      setStudents(data.students);
      setStatuses(Object.fromEntries(data.students.map((student: Student) => [student.id, 'PRESENT'])));
      setReport((await api(`/api/attendance/assignments/${encodeURIComponent(id)}/report`)).records);
    } catch (cause) { setError((cause as Error).message); }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(''); setMessage('');
    try {
      await api('/api/attendance/sessions', { method: 'POST', body: JSON.stringify({ allocationId: selected, date, period, records: students.map(student => ({ studentId: student.id, status: statuses[student.id] })) }) });
      setReport((await api(`/api/attendance/assignments/${encodeURIComponent(selected)}/report`)).records);
      setStaffReport((await api('/api/attendance/reports')).reports);
      setMessage('Attendance saved.');
    } catch (cause) { setError((cause as Error).message); }
  }
  async function requestCorrection(event: React.FormEvent) {
    event.preventDefault(); setError(''); setMessage('');
    try {
      await api('/api/attendance/corrections', { method: 'POST', body: JSON.stringify(correction) });
      setCorrection({ recordId: '', requestedStatus: 'ABSENT', reason: '' });
      setCorrections((await api('/api/attendance/corrections')).corrections);
      setMessage('Correction requested.');
    } catch (cause) { setError((cause as Error).message); }
  }
  async function review(id: string, decision: string) {
    setError(''); setMessage('');
    try {
      await api(`/api/attendance/corrections/${encodeURIComponent(id)}/review`, { method: 'POST', body: JSON.stringify({ decision }) });
      setCorrections((await api('/api/attendance/corrections')).corrections);
      if (selected) setReport((await api(`/api/attendance/assignments/${encodeURIComponent(selected)}/report`)).records);
      setStaffReport((await api('/api/attendance/reports')).reports);
      setMessage('Review saved.');
    } catch (cause) { setError((cause as Error).message); }
  }
  if (!teacher && role !== 'STUDENT') return null;
  const presentCount = records.filter(record => record.status === 'PRESENT').length;
  const lateCount = records.filter(record => record.status === 'LATE').length;
  const bySubject = new Map<string, Summary>();
  for (const entry of summaries) {
    const key = `${entry.subject.id}:${entry.academicYear}`;
    const existing = bySubject.get(key);
    if (!existing) bySubject.set(key, { ...entry });
    else { existing.total += entry.total; existing.present += entry.present; existing.absent += entry.absent; existing.late += entry.late; }
  }
  return <section className="panel"><p className="eyebrow">ATTENDANCE</p><h2>{teacher ? 'Mark attendance' : 'My attendance'}</h2>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    {teacher ? <form className="account-form" onSubmit={submit}>
      <label>Teaching assignment<select required value={selected} onChange={event => void selectAssignment(event.target.value)}><option value="">Select assignment</option>{assignments.map(item => <option key={item.id} value={item.id}>{item.subject.code} · Semester {item.division.semester} {item.division.name} · {item.academicYear}</option>)}</select></label>
      <label>Date<input type="date" required value={date} onChange={event => setDate(event.target.value)}/></label>
      <label>Period<input type="number" min="1" max="20" required value={period} onChange={event => setPeriod(Number(event.target.value))}/></label>
      {selected && students.length === 0 && <p className="muted">No active students are enrolled in this class.</p>}
      {students.map(student => <label key={student.id}>{student.institutionalId} · {student.displayName}<select value={statuses[student.id] || 'PRESENT'} onChange={event => setStatuses({ ...statuses, [student.id]: event.target.value })}><option value="PRESENT">Present</option><option value="ABSENT">Absent</option><option value="LATE">Late</option></select></label>)}
      <button disabled={!students.length}>Save attendance</button>
    </form> : records.length ? <><p>{records.length} classes · {presentCount} present · {lateCount} late · {records.length - presentCount - lateCount} absent</p><h3>Subject-wise attendance</h3><ul>{[...bySubject.values()].map(item => <li key={`${item.subject.id}-${item.academicYear}`}>{item.subject.code} · {item.subject.name} ({item.academicYear}) — {item.present} present, {item.late} late, {item.absent} absent / {item.total} classes</li>)}</ul><h3>Monthly attendance</h3><ul>{summaries.map(item => <li key={`${item.subject.id}-${item.academicYear}-${item.month}`}>{item.month} · {item.subject.code} — {item.present} present, {item.late} late, {item.absent} absent / {item.total} classes</li>)}</ul><h3>Individual records</h3><ul>{records.map(record => <li key={record.id}>{record.session.date.slice(0, 10)} · Period {record.session.period} · {record.session.allocation.subject.code} — {record.status.toLowerCase()}</li>)}</ul></> : <p className="muted">No attendance records yet.</p>}
    {teacher && <><h3>{role === 'HOD' ? 'Department attendance report' : 'My classes attendance report'}</h3><label>Filter by month <input type="month" value={reportMonth} onChange={event => setReportMonth(event.target.value)}/></label>{staffReport.filter(item => !reportMonth || item.month === reportMonth).length ? <ul>{staffReport.filter(item => !reportMonth || item.month === reportMonth).map(item => <li key={`${item.student.id}-${item.subject.id}-${item.division.id}-${item.academicYear}-${item.month}`}>{item.month} · {item.subject.code} · Semester {item.division.semester} {item.division.name} · {item.student.institutionalId} {item.student.displayName} — {item.present} present, {item.late} late, {item.absent} absent / {item.total} classes{role === 'HOD' && ` · ${item.teacher}`}</li>)}</ul> : <p className="muted">No records for this selection.</p>}<h3>Class report</h3>{report.length ? <><ul>{report.map(entry => <li key={entry.id}>{entry.session.date.slice(0, 10)} · Period {entry.session.period} · {entry.student.displayName} — {entry.status.toLowerCase()}</li>)}</ul><form className="account-form" onSubmit={requestCorrection}>
      <label>Attendance record<select required value={correction.recordId} onChange={event => setCorrection({ ...correction, recordId: event.target.value })}><option value="">Select a record</option>{report.map(entry => <option key={entry.id} value={entry.id}>{entry.session.date.slice(0, 10)} · {entry.student.displayName} · {entry.status}</option>)}</select></label>
      <label>Requested status<select value={correction.requestedStatus} onChange={event => setCorrection({ ...correction, requestedStatus: event.target.value })}><option value="PRESENT">Present</option><option value="ABSENT">Absent</option><option value="LATE">Late</option></select></label>
      <label>Reason<input required minLength={5} maxLength={500} value={correction.reason} onChange={event => setCorrection({ ...correction, reason: event.target.value })}/></label><button>Request correction</button></form></> : <p className="muted">Select an assignment to view its records.</p>}
      <h3>Correction requests</h3>{corrections.length ? <ul>{corrections.map(item => <li key={item.id}>{item.record.student.displayName} · {item.record.session.allocation.subject.code} · {item.record.session.date.slice(0, 10)}: {item.originalStatus} → {item.requestedStatus} · {item.status} — {item.reason} (requested by {item.requester.displayName}) {role === 'HOD' && item.status === 'PENDING' && <><button type="button" onClick={() => review(item.id, 'APPROVED')}>Approve</button> <button type="button" onClick={() => review(item.id, 'REJECTED')}>Reject</button></>}</li>)}</ul> : <p className="muted">No correction requests.</p>}</>}
  </section>;
}
