import { API_BASE } from './apiBase';
import { useEffect,useState } from 'react'; import { createRoot } from 'react-dom/client'; import './styles.css'; import './account.css';
import { Academics } from './Academics';
import { PublicSite } from './PublicSite';
import { ClassManagement } from './ClassManagement';
import { Attendance } from './Attendance';
import { Materials } from './Materials';
import { Results } from './Results';
import { Assignments } from './Assignments';
import { GradeSchemes } from './GradeSchemes';
import { Marksheets } from './Marksheets';
import { Library } from './Library';
import { Hostel } from './Hostel';
import { Placements } from './Placements';
import { Fees } from './Fees';
type Role='SUPER_ADMIN'|'MANAGEMENT'|'HOD'|'TEACHER'|'STUDENT'; type User={id:string;institutionalId:string;username:string;displayName:string;role:Role;department:string;mustChangePassword:boolean};
const api=async(path:string,init:RequestInit={})=>{const r=await fetch(`${API_BASE}${path}`,{credentials:'include',headers:{'Content-Type':'application/json',...init.headers},...init});if(r.status===204)return null;const d=await r.json();if(!r.ok)throw new Error(d.error||'Request failed');return d};
const roleName:Record<Role,string>={SUPER_ADMIN:'Super Admin',MANAGEMENT:'Management',HOD:'Head of Department',TEACHER:'Teacher',STUDENT:'Student'};
function Login({onLogin}:{onLogin:(u:User)=>void}){const [username,setUsername]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{onLogin((await api('/api/auth/login',{method:'POST',body:JSON.stringify({username,password})})).user)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}return <main className="login"><section className="brand"><span className="crest">A</span><p>ASTER INSTITUTE OF TECHNOLOGY</p><h1>CampusCore</h1><p className="muted">One secure academic workspace for the CSE community.</p><div className="scope">Phase 1 · Identity & access foundation</div></section><form className="login-card" onSubmit={submit}><p className="eyebrow">CAMPUS PORTAL</p><h2>Welcome back</h2><p className="muted">Use credentials issued by Aster administration.</p><label>Username or institutional email<input value={username} onChange={e=>setUsername(e.target.value)} autoComplete="username"/></label><label>Password<input value={password} onChange={e=>setPassword(e.target.value)} type="password" autoComplete="current-password"/></label>{error&&<p className="error">{error}</p>}<button disabled={busy}>{busy?'Signing in…':'Sign in securely'}</button><p className="hint">No public registration. New student and faculty accounts are issued by management.</p></form></main>}
function ForcePassword({user,onDone}:{user:User;onDone:(u:User)=>void}){const [currentPassword,setCurrent]=useState(''),[newPassword,setNew]=useState(''),[error,setError]=useState('');async function submit(e:React.FormEvent){e.preventDefault();try{onDone((await api('/api/auth/credentials',{method:'PATCH',body:JSON.stringify({currentPassword,newPassword})})).user)}catch(e){setError((e as Error).message)}}return <main className="center"><form className="login-card" onSubmit={submit}><p className="eyebrow">SECURITY REQUIRED</p><h2>Choose a new password</h2><p className="muted">Your initial password must be replaced before continuing.</p><label>Current temporary password<input type="password" value={currentPassword} onChange={e=>setCurrent(e.target.value)}/></label><label>New password (12+ characters)<input type="password" value={newPassword} onChange={e=>setNew(e.target.value)}/></label>{error&&<p className="error">{error}</p>}<button>Save and continue</button></form></main>}
function ResetPassword({id,name,done}:{id:string;name:string;done:()=>void}){
 const [message,setMessage]=useState('')
 const [busy,setBusy]=useState(false)
 async function reset(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault()
  const form=event.currentTarget
  const values=new FormData(form)
  if(values.get('temporaryPassword')!==values.get('confirm'))return setMessage('Passwords do not match.')
  setBusy(true)
  try{
   await api('/api/accounts/'+encodeURIComponent(id)+'/reset-password',{method:'POST',body:JSON.stringify({currentPassword:values.get('currentPassword'),temporaryPassword:values.get('temporaryPassword')})})
   form.reset()
   done()
   setMessage('Password reset. Share the temporary password privately.')
  }catch(error){setMessage((error as Error).message)}finally{setBusy(false)}
 }
 return <details><summary>Reset password</summary><form onSubmit={reset}>
 <p>This signs {name} out and requires a new password at next login.</p>
 <label>Your Super Admin password<input name="currentPassword" type="password" autoComplete="current-password" required/></label>
 <label>Temporary password for {name} (12–128 characters)<input name="temporaryPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128}/></label>
 <label>Confirm temporary password<input name="confirm" type="password" autoComplete="new-password" required/></label>
 <button disabled={busy}>Reset and sign out user</button><p role="status">{message}</p></form></details>
}
function Accounts({role}:{role:Role}){const [accounts,setAccounts]=useState<Array<{id:string;username:string;displayName:string;institutionalId:string;role:Role;mustChangePassword:boolean}>>([]),[message,setMessage]=useState(''),[open,setOpen]=useState(false),[form,setForm]=useState({institutionalId:'',username:'',displayName:'',email:'',temporaryPassword:'',role:'STUDENT' as Role});const canCreate=role==='SUPER_ADMIN'||role==='MANAGEMENT';useEffect(()=>{if(canCreate)api('/api/accounts').then(d=>setAccounts(d.users)).catch(e=>setMessage(e.message))},[]);if(!canCreate)return null;async function create(e:React.FormEvent){e.preventDefault();try{const d=await api('/api/accounts',{method:'POST',body:JSON.stringify({...form,displayName:form.displayName.trim(),institutionalId:form.institutionalId.trim(),username:form.username.trim(),email:form.email.trim()||undefined})});setAccounts([d.user,...accounts]);window.dispatchEvent(new Event('campuscore:accounts-changed'));setMessage(`${d.user.displayName}'s account was issued. Share the temporary password securely.`);setOpen(false);setForm({institutionalId:'',username:'',displayName:'',email:'',temporaryPassword:'',role:'STUDENT'});}catch(e){setMessage((e as Error).message)}}const input=(key:keyof typeof form,label:string,type='text')=><label>{label}<input minLength={key==='temporaryPassword'?12:key==='institutionalId'?4:key==='username'?3:undefined} autoComplete={key==='temporaryPassword'?'new-password':undefined} type={type} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})} required={key!=='email'}/></label>;return <section className="panel"><div className="panel-head"><div><p className="eyebrow">ACCOUNT MANAGEMENT</p><h2>Issued accounts</h2></div><button onClick={()=>setOpen(!open)}>{open?'Close form':'+ Issue account'}</button></div>{open&&<form className="account-form" onSubmit={create}>{input('displayName','Full name')}{input('institutionalId','Institutional ID (4–32 letters, digits or hyphens)')}{input('username','Username')}{input('email','Email (optional)','email')}<label>Role<select value={form.role} onChange={e=>setForm({...form,role:e.target.value as Role})}>{(role==='SUPER_ADMIN'?['STUDENT','TEACHER','HOD','MANAGEMENT']:['STUDENT','TEACHER']).map(r=><option key={r}>{r}</option>)}</select></label>{input('temporaryPassword','Temporary password (12–128 characters)','password')}<button>Issue account</button></form>}<p className="muted">New accounts must replace their temporary password at the first sign-in. Passwords are never displayed after issuance.</p>{message&&<p className={message.includes('issued')?'success':'error'}>{message}</p>}<div className="table">{accounts.map(a=><div key={a.id}><b>{a.displayName}<br/>{a.username}</b><span>{a.institutionalId}</span><span className="pill">{roleName[a.role]}</span><span>{a.mustChangePassword?'Password change pending':'Active'}</span>{role==='SUPER_ADMIN'&&a.role!=='SUPER_ADMIN'&&<ResetPassword id={a.id} name={a.displayName} done={()=>setAccounts(rows=>rows.map(row=>row.id===a.id?{...row,mustChangePassword:true}:row))}/>}</div>)}</div></section>}
import { Guide } from './Guide';
import './navigation.css'
function Profile({user,save}:{user:User;save:(u:User)=>void}){
 const [message,setMessage]=useState('')
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  const form=e.currentTarget, fields=new FormData(form)
  const username=String(fields.get('username')).trim(),newPassword=String(fields.get('newPassword'))
  if(newPassword!==fields.get('confirm'))return setMessage('The new passwords do not match.')
  if(!newPassword&&fields.get('currentPassword'))return setMessage('Enter a new password to change it.')
  try{
   const result=await api('/api/auth/credentials',{method:'PATCH',body:JSON.stringify({username,...(newPassword?{newPassword,currentPassword:fields.get('currentPassword')}:{})})})
   save(result.user);form.reset();setMessage('Credentials saved.')
  }catch(error){setMessage((error as Error).message)}
 }
 return <section className="panel"><h2>Profile &amp; credentials</h2><p>{user.displayName} · {roleName[user.role]} · {user.department} · {user.institutionalId}</p>
 <p>Leave the password fields empty to change only your username.</p>
 <form key={user.username} className="account-form" onSubmit={submit}>
 <label>Username<input name="username" required minLength={3} maxLength={80} autoComplete="username" defaultValue={user.username}/></label>
 <label>Current password<input name="currentPassword" type="password" autoComplete="current-password"/></label>
 <label>New password (12–128 characters)<input name="newPassword" type="password" minLength={12} maxLength={128} autoComplete="new-password"/></label>
 <label>Confirm new password<input name="confirm" type="password" autoComplete="new-password"/></label>
 <button>Save credentials</button></form><p role="status">{message}</p></section>
}
const sections=[['overview','Overview'],['profile','Profile & credentials'],['academics','Academics'],['materials','Learning materials'],['attendance','Attendance & results'],['library','Library'],['hostel','Hostel'],['placements','Placements'],['fees','Fees'],['accounts','Account management']]
function Navigation(){
 const [active,select]=useState(location.hash.slice(1)||'overview')
 const [links,setLinks]=useState(sections)
 useEffect(()=>{
  const sync=()=>select(location.hash.slice(1)||'overview')
  const refresh=()=>setLinks(sections.filter(([id])=>document.getElementById(id)?.childElementCount))
  refresh();document.getElementById(location.hash.slice(1))?.scrollIntoView()
  const observer=new MutationObserver(refresh)
  document.querySelectorAll('.content > [id]').forEach(node=>observer.observe(node,{childList:true}))
  window.addEventListener('hashchange',sync)
  return ()=>{observer.disconnect();window.removeEventListener('hashchange',sync)}
 },[])
 return <nav aria-label="Dashboard">{links.map(([id,label])=><a key={id} href={'#'+id} aria-current={active===id?'location':undefined} className={active===id?'active':''}>{label}</a>)}</nav>
}
function Dashboard({user,onLogout,save}:{save:(u:User)=>void;user:User;onLogout:()=>void}){const [data,setData]=useState<any>();useEffect(()=>{api('/api/dashboard').then(setData)},[]);return <main className="shell"><Guide api={api} role={user.role}/><aside><div className="wordmark"><span className="crest small">A</span> CampusCore</div><p className="college">Aster Institute of Technology<br/>CSE · BTech</p><Navigation/><button className="ghost" onClick={onLogout}>Sign out</button></aside><section className="content"><header id="overview" tabIndex={-1}><div><p className="eyebrow">{roleName[user.role]}</p><h1>Hello, {user.displayName.split(' ')[0]}.</h1><p className="muted">{data?.title||'Loading your workspace…'}</p></div><div className="identity"><b>{user.institutionalId}</b><span>{user.department}</span><button type="button" onClick={onLogout}>Sign out</button></div></header>{data?.accountCount!==undefined&&<section className="stat"><b>{data.accountCount}</b><span>Total institutional accounts</span></section>}<div id="profile" tabIndex={-1}><Profile user={user} save={save}/></div>
<div id="academics" tabIndex={-1}><Academics role={user.role} api={api}/><ClassManagement role={user.role} api={api}/></div>
<div id="materials" tabIndex={-1}><Materials role={user.role} api={api}/><Assignments role={user.role} api={api}/></div>
<div id="attendance" tabIndex={-1}><Attendance role={user.role} api={api}/><GradeSchemes role={user.role} api={api}/><Marksheets role={user.role} api={api}/><Results role={user.role} userId={user.id} api={api}/></div>
<div id="library" tabIndex={-1}><Library role={user.role} api={api}/></div>
<div id="hostel" tabIndex={-1}><Hostel role={user.role} api={api}/></div>
<div id="placements" tabIndex={-1}><Placements role={user.role} api={api}/></div>
<div id="fees" tabIndex={-1}><Fees role={user.role} api={api}/></div>
<div id="accounts" tabIndex={-1}><Accounts role={user.role}/></div></section></main>}
function Portal(){const [user,setUser]=useState<User|null>(null);const [loading,setLoading]=useState(true);useEffect(()=>{api('/api/auth/me').then(d=>setUser(d.user)).catch(()=>{}).finally(()=>setLoading(false))},[]);if(loading)return <main className="center">Loading CampusCore…</main>;if(!user)return <Login onLogin={setUser}/>;if(user.mustChangePassword)return <ForcePassword user={user} onDone={setUser}/>;return <Dashboard save={setUser} user={user} onLogout={async()=>{await api('/api/auth/logout',{method:'POST'});setUser(null)}}/>}createRoot(document.getElementById('root')!).render(window.location.pathname.startsWith('/portal') ? <Portal/> : <PublicSite/>);
