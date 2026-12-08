import { useState } from 'react';
type Api = (path: string, options?: RequestInit) => Promise<any>;
type Source = { number: number; materialId: string; title: string; page: number };

export function AcademicAssistant({ role, api }: { role: string; api: Api }) {
  const [question, setQuestion] = useState(''); const [answer, setAnswer] = useState('');
  const [sources, setSources] = useState<Source[]>([]); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  if (role !== 'STUDENT') return null;
  async function ask(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setAnswer(''); setSources([]);
    try { const data = await api('/api/assistant/ask', { method: 'POST', body: JSON.stringify({ question }) }); setAnswer(data.answer); setSources(data.sources); }
    catch (cause) { setError((cause as Error).message); } finally { setBusy(false); }
  }
  return <section className="panel"><p className="eyebrow">ACADEMIC ASSISTANT</p><h2>Ask about your course materials</h2><p className="muted">Answers use text from your accessible PDFs. Check the cited materials for accuracy.</p>
    <form className="account-form" onSubmit={ask}><label>Question<textarea required minLength={3} maxLength={1000} value={question} onChange={event => setQuestion(event.target.value)}/></label><button disabled={busy}>{busy ? 'Looking through materials…' : 'Ask'}</button></form>
    {error && <p className="error" role="alert">{error}</p>}{answer && <div><p style={{ whiteSpace: 'pre-wrap' }}>{answer}</p>{sources.length > 0 && <><h3>Sources</h3><ul>{sources.map(source => <li key={source.number}>[{source.number}] <a href={`https://campuscore-api1.onrender.com/api/materials/${encodeURIComponent(source.materialId)}/file`}>{source.title}</a> · page {source.page}</li>)}</ul></>}</div>}
  </section>;
}
