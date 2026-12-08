import { API_BASE } from './apiBase';
import { useEffect, useState } from 'react';
import {ChatBoundary} from './ChatBoundary';
type Api = (path: string, options?: RequestInit) => Promise<any>;
type Source = { number: number; materialId: string; title: string; page: number };

export function AcademicAssistant(props:{role:string;api:Api}) {
  return <ChatBoundary><CourseChat {...props}/></ChatBoundary>;
}
function CourseChat({ role, api }: { role: string; api: Api }) {
  const [question, setQuestion] = useState(''); const [answer, setAnswer] = useState('');
  const [sources, setSources] = useState<Source[]>([]); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const [files,filesSet]=useState<{id:string,title:string,fileName:string}[]>([]);
  const [materialId,select]=useState('');
  useEffect(()=>{if(role==='STUDENT')api('/api/materials').then(d=>filesSet(d.materials)).catch(e=>setError(e.message))},[role,api]);
  if (role !== 'STUDENT') return null;
  async function ask(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setAnswer(''); setSources([]);
    try {
      const data = await api('/api/assistant/ask', { method: 'POST', body: JSON.stringify({ question, materialId:materialId||undefined }) });
      if(typeof data?.answer !== 'string') throw new Error('The assistant returned an unreadable reply. Please try again.');
      setAnswer(data.answer);
      setSources(Array.isArray(data.sources) ? data.sources.filter((s:Source)=>typeof s?.title==='string' && typeof s.materialId==='string' && Number.isInteger(s.number) && Number.isInteger(s.page)) : []);
    }
    catch (cause) { setError((cause as Error).message); } finally { setBusy(false); }
  }
  return <section className="panel"><p className="eyebrow">ACADEMIC ASSISTANT</p><h2>Ask about your course materials</h2><p className="muted">Answers use text from your accessible PDFs. Check the cited materials for accuracy.</p>
    <form className="account-form" onSubmit={ask}><label>Teacher PDF<select disabled={busy} value={materialId} onChange={e=>{select(e.target.value);setAnswer("");setSources([]);setError("")}}><option value="">Search recent course PDFs</option>{files.map(f=><option key={f.id} value={f.id}>{f.title} · {f.fileName}</option>)}</select></label><label>Question<textarea required minLength={3} maxLength={1000} value={question} disabled={busy} onChange={event => setQuestion(event.target.value)}/></label><button disabled={busy}>{busy ? 'Looking through materials…' : 'Ask'}</button></form>
    {error && <p className="error" role="alert">{error}</p>}{answer && <div><p style={{ whiteSpace: 'pre-wrap' }}>{answer}</p>{sources.length > 0 && <><h3>Sources</h3><ul>{sources.map(source => <li key={source.number}>[{source.number}] <a href={`${API_BASE}/api/materials/${encodeURIComponent(source.materialId)}/file`}>{source.title}</a> · page {source.page}</li>)}</ul></>}</div>}
  </section>;
}
