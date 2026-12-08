import {AcademicAssistant} from './AcademicAssistant'
import {useState,useEffect,useRef} from 'react'
import './guide.css'
import {ChatBoundary} from './ChatBoundary'
function targets(){return Array.from(document.querySelectorAll<HTMLElement>('.content h2, .identity button'))}
type Props={role:string,api:(p:string,o?:RequestInit)=>Promise<any>}
export function Guide(props:Props){return <ChatBoundary><Conversation {...props}/></ChatBoundary>}
function Conversation({api,role}:Props){
 const [study,mode]=useState(role==="STUDENT")

 const [open,show]=useState(false),[q,set]=useState(''),[busy,wait]=useState(false)
 const [chat,update]=useState<{question:string,answer:string,links:string[]}[]>([])
 const end=useRef<HTMLDivElement>(null)
 useEffect(()=>{
   const panel=end.current?.parentElement
   if(panel)panel.scrollTop=panel.scrollHeight
 },[chat,open,busy])
 async function ask(){
 const question=q.trim()
 if(!question||busy)return
 wait(true);set('')
 const available=targets().map(e=>e.textContent?.trim()||'')
 update([...chat,{question,answer:'Looking through the portal guide…',links:[]}])
 try{
 const result=await api('/api/guide',{method:'POST',body:JSON.stringify({question,available,history:chat.slice(-4)})})
 const answer=typeof result?.answer==='string' && result.answer.trim()
   ? result.answer : 'The guide returned an unreadable reply. Please try again.'
 const links=available.filter(name=>name && Array.isArray(result?.links) && result.links.includes(name))
 update([...chat,{question,answer,links}])
 }catch{update([...chat,{question,answer:'Could not reach the guide. Please try again.',links:[]}])}finally{wait(false)}
 }
 function jump(name:string){const el=targets().find(e=>e.textContent?.trim()===name);if(el){show(false);el.tabIndex=-1;el.focus();el.scrollIntoView({block:'center'})}}
 return <div className="portalGuide">{open&&<section aria-label="Campus guide"><strong>Ask CampusCore</strong>
 {role==="STUDENT"&&<div><button aria-pressed={study} onClick={()=>mode(true)}>Course PDFs</button><button aria-pressed={!study} onClick={()=>mode(false)}>Portal help</button></div>}
 {study?<AcademicAssistant role={role} api={api}/>:<><button disabled={busy} onClick={()=>update([])}>New chat</button>
 {!chat.length&&<p>Ask me how to use your dashboard. Try “Where are my notes?” or “How do I check attendance?”</p>}
 <div role="log">{chat.map((m,i)=><article key={i}><p><b>You</b> · {m.question}</p><p style={{whiteSpace:'pre-wrap'}}>{m.answer}</p>{m.links?.map(n=><button key={n} onClick={()=>jump(n)}>Open {n} →</button>)}</article>)}</div>
 <form onSubmit={e=>{e.preventDefault();void ask()}}><input autoFocus maxLength={500} aria-label="Ask CampusCore" placeholder="Ask a question or follow up…" value={q} onChange={e=>set(e.target.value)}/><button disabled={busy||!q.trim()}>Send</button></form><div ref={end}/></>}</section>}
 <button aria-expanded={open} onClick={()=>show(!open)}>{open?'Close chat':'Ask CampusCore'}</button></div>
}
