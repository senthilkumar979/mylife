"use client";
import {useEffect,useMemo,useState} from "react";
import {Check,CheckCircle2,Circle,ClipboardList,Inbox,Lightbulb,ListTodo,Plus,Sparkles,Sun,Target,Cloud,CloudOff,Users,Download,Upload,Bell,Copy,ShieldCheck} from "lucide-react";
import {doc,getDoc} from "firebase/firestore";
import {httpsCallable} from "firebase/functions";
import {getFirebaseAuth,getFirebaseMessaging,getFirestoreDb,getFunctionsClient} from "@/lib/firebase/config";
import {ensureAnonymousIdentity} from "@/lib/firebase/identity";
import {withTimeout} from "@/lib/withTimeout";
import {flushPending,loadLocalRecords,removeRecord,saveRecord,subscribeToRecords} from "@/lib/sync/records";
import {createPortableExport,importPortableExport} from "@/lib/portable/export";
import {localDb,type LocalRecord} from "@/lib/local/db";
import type {UserProfile} from "@/types/domain";

type Notice={kind:"success"|"error"|"info";text:string};
const today=()=>new Intl.DateTimeFormat("en-CA").format(new Date());
export default function HomePage(){
 const [profile,setProfile]=useState<UserProfile|null>(null),[booting,setBooting]=useState(true),[records,setRecords]=useState<LocalRecord[]>([]);
 const [name,setName]=useState(""),[pairCode,setPairCode]=useState(""),[invite,setInvite]=useState(""),[invitePurpose,setInvitePurpose]=useState<"member"|"device">("member");
 const [capture,setCapture]=useState(""),[task,setTask]=useState(""),[scope,setScope]=useState<"personal"|"family">("personal");
 const [reminderTitle,setReminderTitle]=useState(""),[reminderAt,setReminderAt]=useState("");
 const [notice,setNotice]=useState<Notice|null>(null),[busy,setBusy]=useState(false),[scriptToken,setScriptToken]=useState("");
 const [online,setOnline]=useState(true);
 const routines=records.filter(r=>r.kind==="routine"),tasks=records.filter(r=>r.kind==="task"),captures=records.filter(r=>r.kind==="capture");
 const completed=routines.filter(r=>r.data.completed===true).length;
 const openTasks=tasks.filter(r=>r.data.isCompleted!==true).length;
 const dateLabel=useMemo(()=>new Intl.DateTimeFormat("en-BE",{weekday:"long",day:"numeric",month:"long"}).format(new Date()),[]);
 useEffect(()=>{if(profile&&online)void flushPending(profile);},[profile,online]);
 useEffect(()=>{
   const onOnline=()=>setOnline(true),onOffline=()=>setOnline(false);window.addEventListener("online",onOnline);window.addEventListener("offline",onOffline);setOnline(navigator.onLine);
   let stop:(()=>void)|undefined;
   void (async()=>{
     try{
       const user=await ensureAnonymousIdentity();
       if(!user)return;
       let p:UserProfile|null=null;
       try{
         const snap=await withTimeout(getDoc(doc(getFirestoreDb(),"users",user.uid)),8000,"Timed out loading your MyLife profile.");
         if(snap.exists()){p=snap.data() as UserProfile;await localDb.profiles.put({id:user.uid,...p});}
       }catch{
         const cached=await localDb.profiles.get(user.uid);
         if(cached){const {id:_id,...value}=cached;p=value;}
         else setNotice({kind:"error",text:"Could not load your cloud profile. Create Cloud Firestore for this Firebase project, then reload."});
       }
       if(!p){const cached=await localDb.profiles.get(user.uid);if(cached){const {id:_id,...value}=cached;p=value;}}
       if(p){
         setProfile(p);
         const local=await loadLocalRecords(p);setRecords(local.filter(item=>!item.deletedAt));
         stop=subscribeToRecords(p,setRecords,()=>setNotice({kind:"info",text:"Offline: showing this device's saved data. Sync will resume when connected."}));
         if(navigator.onLine)await flushPending(p);
       }
     }catch(error){setNotice({kind:"error",text:error instanceof Error?error.message:"Unable to start MyLife."});}
     finally{setBooting(false);}
   })();
   return()=>{stop?.();window.removeEventListener("online",onOnline);window.removeEventListener("offline",onOffline);};
 },[]);
 async function call<T>(name:string,data:Record<string,unknown>={}):Promise<T>{
   const fn=httpsCallable<Record<string,unknown>,T>(getFunctionsClient(),name);return (await fn(data)).data;
 }
 async function createFamily(){
   setBusy(true);try{const p=await call<UserProfile>("createFamily",{displayName:name,deviceLabel:navigator.userAgent.includes("iPhone")?"iPhone":"Web browser"});const uid=getFirebaseAuth().currentUser?.uid;if(uid)await localDb.profiles.put({id:uid,...p});setProfile(p);setNotice({kind:"success",text:"Your MyLife family is ready."});window.location.reload();}
   catch(e){setNotice({kind:"error",text:e instanceof Error?e.message:"Could not create family."});}finally{setBusy(false);}
 }
 async function joinFamily(){
   setBusy(true);try{const p=await call<UserProfile>("redeemPairingCode",{code:pairCode,displayName:name,deviceLabel:navigator.userAgent.includes("iPhone")?"iPhone":"Web browser"});const uid=getFirebaseAuth().currentUser?.uid;if(uid)await localDb.profiles.put({id:uid,...p});setProfile(p);setNotice({kind:"success",text:"This device is now paired."});window.location.reload();}
   catch(e){setNotice({kind:"error",text:e instanceof Error?e.message:"Could not redeem code."});}finally{setBusy(false);}
 }
 async function generateCode(){
   setBusy(true);try{const result=await call<{code:string;expiresAt:string}>("createPairingCode",{purpose:invitePurpose});setInvite(result.code);setNotice({kind:"success",text:`Code expires at ${new Date(result.expiresAt).toLocaleTimeString()}.`});}
   catch(e){setNotice({kind:"error",text:e instanceof Error?e.message:"Could not create code."});}finally{setBusy(false);}
 }
 async function add(kind:"task"|"capture"|"routine",text:string){
   if(!profile||!text.trim())return;
   const data=kind==="task"?{title:text.trim(),isCompleted:false,priority:"normal",createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}:
     kind==="capture"?{content:text.trim(),status:"inbox",capturedAt:new Date().toISOString()}:{name:text.trim(),completed:false,createdAt:new Date().toISOString()};
   try{const item=await saveRecord(profile,{kind,scope,data});setRecords(current=>[...current.filter(x=>x.id!==item.id),item]);if(item.syncState==="pending")setNotice({kind:"info",text:"Saved on this device. It will sync automatically when online."});if(kind==="task")setTask("");else setCapture("");}
   catch(e){setNotice({kind:"info",text:"Saved on this device. It will sync when the connection is restored."});}
 }
 async function toggle(item:LocalRecord){
   if(!profile)return;const data={...item.data};
   if(item.kind==="routine")data.completed=!Boolean(data.completed);else data.isCompleted=!Boolean(data.isCompleted);
   try{const saved=await saveRecord(profile,{id:item.remoteId,kind:item.kind,scope:item.scope,data});setRecords(current=>current.map(x=>x.id===item.id?saved:x));if(saved.syncState==="pending")setNotice({kind:"info",text:"Change saved locally and queued for sync."});}
   catch{setNotice({kind:"info",text:"Change saved locally and queued for sync."});}
 }
 async function enableNotifications(){
   try{
     if(!("Notification"in window)||Notification.requestPermission===undefined)throw new Error("Notifications are not supported in this browser.");
     const permission=await Notification.requestPermission();if(permission!=="granted")throw new Error("Notification permission was not granted.");
     const messaging=await getFirebaseMessaging();if(!messaging)throw new Error("Firebase Messaging is not supported here.");
     const registration=await navigator.serviceWorker.ready;
     const token=await (await import("firebase/messaging")).getToken(messaging,{vapidKey:process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,serviceWorkerRegistration:registration});
     if(!token)throw new Error("Could not register this device for notifications.");
     await call("registerPushToken",{token,deviceLabel:navigator.userAgent.includes("iPhone")?"iPhone":"Web browser"});
     setNotice({kind:"success",text:"Notifications enabled for this device."});
   }catch(e){setNotice({kind:"error",text:e instanceof Error?e.message:"Unable to enable notifications."});}
 }
 async function exportData(){
   const data=await createPortableExport();const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`mylife-pwa-export-${today()}.json`;a.click();URL.revokeObjectURL(url);
 }
 async function importData(file:File){
   if(!profile)return;try{const raw=JSON.parse(await file.text()) as unknown;const count=await importPortableExport(raw,input=>saveRecord(profile,input));setRecords((await loadLocalRecords(profile)).filter(item=>!item.deletedAt));setNotice({kind:"success",text:`Imported ${count} records. Sync is running.`});}
   catch(e){setNotice({kind:"error",text:e instanceof Error?e.message:"Import failed."});}
 }
 async function scheduleReminder(){
   if(!reminderTitle.trim()||!reminderAt)return;
   try{await call("scheduleReminder",{title:reminderTitle.trim(),body:"A reminder from MyLife.",dueAtMs:new Date(reminderAt).getTime()});setReminderTitle("");setReminderAt("");setNotice({kind:"success",text:"Reminder scheduled for your family devices."});}
   catch(e){setNotice({kind:"error",text:e instanceof Error?e.message:"Could not schedule reminder."});}
 }
 async function revokeWidgetToken(){
   if(!scriptToken)return;
   try{await call("revokeScriptableToken",{token:scriptToken});setScriptToken("");setNotice({kind:"success",text:"Scriptable token revoked."});}
   catch(e){setNotice({kind:"error",text:e instanceof Error?e.message:"Could not revoke token."});}
 }
 async function createWidgetToken(){
   try{const result=await call<{token:string}>("createScriptableToken");setScriptToken(result.token);setNotice({kind:"success",text:"Scriptable token created. Copy it now; it is shown only once."});}
   catch(e){setNotice({kind:"error",text:e instanceof Error?e.message:"Could not create Scriptable token."});}
 }
 if(booting)return <main className="main-content"><div className="panel panel-pad">Restoring your MyLife workspace…</div></main>;
 if(!profile)return <main className="onboarding"><div className="brand"><div className="brand-mark"><Sparkles size={18}/></div>MyLife</div><div className="onboarding-card"><div className="eyebrow">Your personal space</div><h1 className="page-title">One life. All your devices.</h1><p className="muted">Create your family space on the first device, then pair your other devices and invite one family member.</p><label>Your display name<input value={name} onChange={e=>setName(e.target.value)} placeholder="Name"/></label><button className="primary-button wide" disabled={busy||!name.trim()} onClick={createFamily}>Create family workspace</button><div className="or">or pair this device</div><label>8-character pairing code<input value={pairCode} onChange={e=>setPairCode(e.target.value.toUpperCase())} placeholder="ABCD2345" maxLength={8}/></label><button className="secondary-button wide" disabled={busy||pairCode.length!==8} onClick={joinFamily}>Pair device / join family</button>{notice&&<p className={`notice ${notice.kind}`}>{notice.text}</p>}</div></main>;
 return <div className="app-shell">
  <aside className="sidebar"><div className="brand"><div className="brand-mark"><Sparkles size={18}/></div>MyLife</div><div className="nav-group"><div className="nav-label">Workspace</div><a className="nav-item active" href="#today"><Target size={17}/>Quick View</a><a className="nav-item" href="#routines"><CheckCircle2 size={17}/>Routines</a><a className="nav-item" href="#tasks"><ListTodo size={17}/>Tasks</a><a className="nav-item" href="#inbox"><Inbox size={17}/>Capture Inbox</a></div><div className="nav-group"><div className="nav-label">Your space</div><div className="nav-item"><Users size={17}/>{profile.role==="owner"?"Family owner":"Family member"}</div><div className="nav-item"><ShieldCheck size={17}/>{profile.displayName}</div></div><div className="sidebar-bottom"><div style={{fontWeight:800,fontSize:12,marginBottom:5}}>A little progress adds up.</div><div className="muted" style={{fontSize:10,lineHeight:1.5}}>Your data stays in your personal or shared family space.</div></div></aside>
  <main className="main-content" id="today"><header className="topbar"><div><div className="eyebrow">{dateLabel}</div><h1 className="page-title">Your day, in focus.</h1></div><div className="profile-chip"><div className="avatar">{profile.displayName.slice(0,1).toUpperCase()}</div><span>{profile.displayName}</span><span className={online?"status-dot online":"status-dot offline"}/></div></header>
   <section className="hero"><div className="eyebrow" style={{color:"#c7c8d9"}}>A fresh page, a clear mind</div><div className="hero-title">Make today count.</div><div className="hero-sub">Small steps. Meaningful momentum.</div><div className="stat-row"><div className="stat"><div className="stat-icon"><Check size={15}/></div><div><div className="stat-value">{completed}/{routines.length}</div><div className="stat-label">Routines complete</div></div></div><div className="stat"><div className="stat-icon"><ClipboardList size={15}/></div><div><div className="stat-value">{openTasks}</div><div className="stat-label">Open tasks</div></div></div><div className="stat"><div className="stat-icon"><Inbox size={15}/></div><div><div className="stat-value">{captures.length}</div><div className="stat-label">In your inbox</div></div></div></div></section>
   {notice&&<div className={`notice ${notice.kind}`}>{notice.text}<button onClick={()=>setNotice(null)} aria-label="Dismiss message">×</button></div>}
   <div className="dashboard-grid"><div style={{display:"grid",gap:18}}>
    <section className="panel panel-pad" id="routines"><div className="scope-switch"><span>Save new items to</span><button className={scope==="personal"?"selected":""} onClick={()=>setScope("personal")}>Personal</button><button className={scope==="family"?"selected":""} onClick={()=>setScope("family")}>Family</button></div><div className="section-head"><h2 className="section-title">Today's routines</h2><span className="muted">{completed} of {routines.length} complete</span></div>{routines.length===0?<div className="empty">No routines yet. Add one to start building your daily rhythm.</div>:<div className="routine-list">{routines.map(item=><div className="routine-row" key={item.id}><div className="routine-symbol"><Sun size={17}/></div><div className="routine-info"><div className="routine-name">{String(item.data.name??"Routine")}</div><div className="routine-note">{item.scope==="family"?"Shared with family":"Personal routine"}</div><div className="progress-track"><div className="progress-fill" style={{width:item.data.completed?"100%":"0%"}}/></div></div><button className={`check-button ${item.data.completed?"done":""}`} onClick={()=>toggle(item)} aria-label="Toggle routine">{item.data.completed?<Check size={15}/>:<Circle size={15}/>}</button></div>)}</div>}<form className="quick-add" onSubmit={e=>{e.preventDefault();void add("routine",(e.currentTarget.elements.namedItem("routine") as HTMLInputElement).value);(e.currentTarget.elements.namedItem("routine") as HTMLInputElement).value="";}}><input name="routine" placeholder="Add a routine…" aria-label="Add routine"/><button className="primary-button" type="submit"><Plus size={15}/></button></form></section>
    <section className="panel panel-pad" id="tasks"><div className="section-head"><h2 className="section-title">Tasks to focus on</h2><span className="muted">{openTasks} open</span></div>{tasks.length===0?<div className="empty">Nothing on your task list. Add a task when something needs your attention.</div>:<div className="task-list">{tasks.map(item=><div className="task-row" key={item.id}><button className={`task-check ${item.data.isCompleted?"done":""}`} onClick={()=>toggle(item)} aria-label="Toggle task">{item.data.isCompleted?<Check size={13}/>:null}</button><div style={{minWidth:0}}><div className={`task-title ${item.data.isCompleted?"done":""}`}>{String(item.data.title??"Task")}</div><div className="task-meta">{String(item.data.dueDate??"No due date")}</div></div><span className={`priority ${String(item.data.priority??"normal")}`}>{String(item.data.priority??"normal")}</span></div>)}</div>}<form className="quick-add" onSubmit={e=>{e.preventDefault();void add("task",task);}}><input value={task} onChange={e=>setTask(e.target.value)} placeholder="Add a task…" aria-label="Add task"/><button className="primary-button" type="submit" disabled={!task.trim()}><Plus size={15}/></button></form></section>
   </div><aside style={{display:"grid",gap:18}}><section className="panel panel-pad" id="inbox"><div className="section-head"><h2 className="section-title">Capture inbox</h2><span className="muted">{captures.length} items</span></div><div className="inbox-card"><div className="inbox-number">{captures.length}</div><div><div style={{fontWeight:800,fontSize:12}}>Ideas, safely captured.</div><div className="muted" style={{fontSize:10,marginTop:3}}>Clear your mind. Sort them later.</div></div><Lightbulb size={22} color="#8067e8"/></div><form className="quick-add" onSubmit={e=>{e.preventDefault();void add("capture",capture);}}><input value={capture} onChange={e=>setCapture(e.target.value)} placeholder="Capture a thought…" aria-label="Capture a thought"/><button className="primary-button" type="submit" disabled={!capture.trim()}><Plus size={15}/></button></form><div style={{marginTop:15,display:"grid",gap:11}}>{captures.slice(0,6).map(item=><div key={item.id} className="capture-row"><div>{String(item.data.content??"")}</div><button className="icon-button" onClick={()=>void removeRecord(profile,item).then(()=>setRecords(current=>current.filter(x=>x.id!==item.id)))} aria-label="Delete capture">×</button></div>)}</div></section>
    <section className="panel panel-pad"><div className="section-head"><h2 className="section-title">Family & devices</h2><Users size={17}/></div><p className="muted small">Pair another device to your profile, or invite your wife as a separate family member.</p><select value={invitePurpose} onChange={e=>setInvitePurpose(e.target.value as "member"|"device")}><option value="member">Invite family member</option><option value="device">Pair my other device</option></select><button className="secondary-button wide" onClick={generateCode} disabled={busy}>Generate pairing code</button>{invite&&<div className="code-panel"><strong>{invite}</strong><button className="icon-button" onClick={()=>void navigator.clipboard.writeText(invite)} aria-label="Copy code"><Copy size={16}/></button><span>Valid for 10 minutes · single use</span></div>}</section>
    <section className="panel panel-pad"><div className="section-head"><h2 className="section-title">Reminders</h2><Bell size={17}/></div><input className="settings-input" value={reminderTitle} onChange={e=>setReminderTitle(e.target.value)} placeholder="Reminder title"/><input className="settings-input" type="datetime-local" value={reminderAt} onChange={e=>setReminderAt(e.target.value)}/><button className="secondary-button wide" onClick={scheduleReminder} disabled={!reminderTitle.trim()||!reminderAt}>Schedule family reminder</button></section>
    <section className="panel panel-pad"><div className="section-head"><h2 className="section-title">Settings & portability</h2><Cloud size={17}/></div><button className="secondary-button wide" onClick={enableNotifications}><Bell size={15}/> Enable this device's notifications</button><div className="button-row"><button className="secondary-button" onClick={exportData}><Download size={15}/> Export JSON</button><label className="secondary-button upload-label"><Upload size={15}/> Import JSON<input type="file" accept="application/json,.json" onChange={e=>{const f=e.target.files?.[0];if(f)void importData(f);e.currentTarget.value="";}}/></label></div><button className="secondary-button wide" onClick={createWidgetToken}>Create Scriptable widget token</button>{scriptToken&&<div className="token-panel"><code>{scriptToken}</code><button className="icon-button" onClick={()=>void navigator.clipboard.writeText(scriptToken)} aria-label="Copy Scriptable token"><Copy size={15}/></button><small>Save this in Scriptable Keychain. It will not be shown again.</small><small>Endpoint: https://europe-west1-${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.cloudfunctions.net/scriptableRead</small><button className="secondary-button wide" onClick={revokeWidgetToken}>Revoke this token</button></div>}</section>
   </aside></div>
   <footer className="footer"><span>{online?<><Cloud size={14}/> Connected</>:<><CloudOff size={14}/> Offline · changes stay on this device</>}</span><span>MyLife · Private by design</span></footer>
  </main><nav className="mobile-nav"><a className="active" href="#today"><Target size={18}/>Today</a><a href="#routines"><CheckCircle2 size={18}/>Routines</a><a href="#tasks"><ListTodo size={18}/>Tasks</a><a href="#inbox"><Inbox size={18}/>Inbox</a></nav>
 </div>;
}