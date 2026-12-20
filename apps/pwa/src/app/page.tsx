"use client";

import { useMemo, useState } from "react";
import { BookOpen, Check, CheckCircle2, Circle, ClipboardList, Coffee, Heart, Inbox, Lightbulb, ListTodo, Plus, Sparkles, Sun, Target } from "lucide-react";

type Routine = { id: string; title: string; note: string; icon: "sun" | "coffee" | "book"; done: boolean };
type Task = { id: string; title: string; due: string; priority: "high" | "normal" | "low"; done: boolean };
type Capture = { id: string; text: string; createdAt: string };

const initialRoutines: Routine[] = [
  { id: "r1", title: "Morning movement", note: "10 minutes · Daily", icon: "sun", done: true },
  { id: "r2", title: "Read a few pages", note: "20 minutes · Daily", icon: "book", done: false },
  { id: "r3", title: "Plan the day", note: "5 minutes · Weekdays", icon: "coffee", done: false }
];
const initialTasks: Task[] = [
  { id: "t1", title: "Review this week's priorities", due: "Today", priority: "high", done: false },
  { id: "t2", title: "Update reading progress", due: "Today", priority: "normal", done: false },
  { id: "t3", title: "Prepare family shopping list", due: "Tomorrow", priority: "low", done: false }
];
const initialCaptures: Capture[] = [
  { id: "c1", text: "Explore a better weekly planning ritual", createdAt: "Just now" },
  { id: "c2", text: "Book recommendation to look up", createdAt: "Yesterday" }
];

function RoutineGlyph({ icon }: { icon: Routine["icon"] }) {
  if (icon === "sun") return <Sun size={17}/>;
  if (icon === "coffee") return <Coffee size={17}/>;
  return <BookOpen size={17}/>;
}

export default function HomePage() {
  const [routines, setRoutines] = useState(initialRoutines);
  const [tasks, setTasks] = useState(initialTasks);
  const [captures, setCaptures] = useState(initialCaptures);
  const [captureText, setCaptureText] = useState("");
  const completedRoutines = routines.filter(item => item.done).length;
  const openTasks = tasks.filter(item => !item.done).length;
  const completion = routines.length ? Math.round(completedRoutines / routines.length * 100) : 0;
  const dateLabel = useMemo(() => new Intl.DateTimeFormat("en-BE", { weekday:"long", day:"numeric", month:"long" }).format(new Date()), []);

  function toggleRoutine(id: string) {
    setRoutines(current => current.map(item => item.id === id ? { ...item, done: !item.done } : item));
  }
  function toggleTask(id: string) {
    setTasks(current => current.map(item => item.id === id ? { ...item, done: !item.done } : item));
  }
  function addCapture(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = captureText.trim();
    if (!text) return;
    setCaptures(current => [{ id: crypto.randomUUID(), text, createdAt: "Just now" }, ...current]);
    setCaptureText("");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Sparkles size={18}/></div>MyLife</div>
        <div className="nav-group">
          <div className="nav-label">Workspace</div>
          <a className="nav-item active" href="#"><Target size={17}/>Quick View</a>
          <a className="nav-item" href="#"><CheckCircle2 size={17}/>Routines</a>
          <a className="nav-item" href="#"><ListTodo size={17}/>Tasks</a>
          <a className="nav-item" href="#"><Inbox size={17}/>Capture Inbox</a>
        </div>
        <div className="nav-group">
          <div className="nav-label">Personal</div>
          <a className="nav-item" href="#"><BookOpen size={17}/>Reading</a>
          <a className="nav-item" href="#"><Heart size={17}/>Wellbeing</a>
        </div>
        <div className="sidebar-bottom">
          <div style={{fontWeight:800,fontSize:12,marginBottom:5}}>A little progress adds up.</div>
          <div className="muted" style={{fontSize:10,lineHeight:1.5}}>Keep your day intentional, one small action at a time.</div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <div className="eyebrow">{dateLabel}</div>
            <h1 className="page-title">Your day, in focus.</h1>
          </div>
          <div className="profile-chip"><div className="avatar">S</div><span>Personal space</span></div>
        </header>

        <section className="hero">
          <div className="eyebrow" style={{color:"#c7c8d9"}}>A fresh page, a clear mind</div>
          <div className="hero-title">Make today count.</div>
          <div className="hero-sub">Small steps. Meaningful momentum.</div>
          <div className="stat-row">
            <div className="stat"><div className="stat-icon"><Check size={15}/></div><div><div className="stat-value">{completedRoutines}/{routines.length}</div><div className="stat-label">Routines complete</div></div></div>
            <div className="stat"><div className="stat-icon"><ClipboardList size={15}/></div><div><div className="stat-value">{openTasks}</div><div className="stat-label">Open tasks</div></div></div>
            <div className="stat"><div className="stat-icon"><Inbox size={15}/></div><div><div className="stat-value">{captures.length}</div><div className="stat-label">In your inbox</div></div></div>
          </div>
        </section>

        <div style={{height:19}}/>
        <div className="dashboard-grid">
          <div style={{display:"grid",gap:18}}>
            <section className="panel panel-pad">
              <div className="section-head"><h2 className="section-title">Today's routines</h2><a href="#" className="section-link">View all</a></div>
              <div className="routine-list">
                {routines.map(item => (
                  <div className="routine-row" key={item.id}>
                    <div className="routine-symbol"><RoutineGlyph icon={item.icon}/></div>
                    <div className="routine-info">
                      <div className="routine-name">{item.title}</div>
                      <div className="routine-note">{item.note}</div>
                      <div className="progress-track"><div className="progress-fill" style={{width:item.done ? "100%" : "0%"}}/></div>
                    </div>
                    <button className={`check-button ${item.done ? "done" : ""}`} onClick={() => toggleRoutine(item.id)} aria-label={`Mark ${item.title} ${item.done ? "incomplete" : "complete"}`}>{item.done ? <Check size={15}/> : <Circle size={15}/>}</button>
                  </div>
                ))}
              </div>
            </section>

            <section className="panel panel-pad">
              <div className="section-head"><h2 className="section-title">Tasks to focus on</h2><a href="#" className="section-link">All tasks</a></div>
              <div className="task-list">
                {tasks.map(item => (
                  <div className="task-row" key={item.id}>
                    <button className={`task-check ${item.done ? "done" : ""}`} onClick={() => toggleTask(item.id)} aria-label={`Mark ${item.title} ${item.done ? "incomplete" : "complete"}`}>{item.done ? <Check size={13}/> : null}</button>
                    <div style={{minWidth:0}}>
                      <div className={`task-title ${item.done ? "done" : ""}`}>{item.title}</div>
                      <div className="task-meta">{item.due}</div>
                    </div>
                    <span className={`priority ${item.priority}`}>{item.priority}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <aside style={{display:"grid",gap:18}}>
            <section className="panel panel-pad">
              <div className="section-head"><h2 className="section-title">Capture inbox</h2><span className="muted" style={{fontSize:10,fontWeight:700}}>{captures.length} items</span></div>
              <div className="inbox-card"><div className="inbox-number">{captures.length}</div><div><div style={{fontWeight:800,fontSize:12}}>Ideas, safely captured.</div><div className="muted" style={{fontSize:10,marginTop:3}}>Clear your mind. Sort them later.</div></div><Lightbulb size={22} color="#8067e8"/></div>
              <form className="quick-add" onSubmit={addCapture}>
                <input value={captureText} onChange={event => setCaptureText(event.target.value)} placeholder="Capture a thought…" aria-label="Capture a thought"/>
                <button className="primary-button" type="submit" aria-label="Add capture"><Plus size={15}/></button>
              </form>
              <div style={{marginTop:15,display:"grid",gap:11}}>
                {captures.slice(0,4).map(item => <div key={item.id} style={{paddingBottom:10,borderBottom:"1px solid #f0eff5"}}><div style={{fontSize:11,fontWeight:650,lineHeight:1.45}}>{item.text}</div><div className="muted" style={{fontSize:9,marginTop:4}}>{item.createdAt}</div></div>)}
              </div>
            </section>
            <section className="panel panel-pad">
              <div className="section-head"><h2 className="section-title">A moment to reflect</h2><Sparkles size={17} color="#8067e8"/></div>
              <div style={{fontSize:13,fontWeight:750,lineHeight:1.55}}>“Great things are done by a series of small things brought together.”</div>
              <div className="muted" style={{fontSize:10,marginTop:9}}>Vincent van Gogh</div>
            </section>
            <section style={{padding:"17px 18px",borderRadius:18,background:"#fff4ed",border:"1px solid #f7e6da"}}>
              <div style={{display:"flex",gap:10,alignItems:"center"}}><div style={{width:32,height:32,borderRadius:11,display:"grid",placeItems:"center",background:"#ffe2d5",color:"#bd7454"}}><Coffee size={17}/></div><div style={{fontSize:12,fontWeight:800}}>Take a mindful pause</div></div>
              <div style={{fontSize:10,color:"#9b725e",marginTop:9,lineHeight:1.5}}>A short pause can make the next hour feel lighter.</div>
            </section>
          </aside>
        </div>
      </main>

      <nav className="mobile-nav">
        <a className="active" href="#"><Target size={18}/>Today</a>
        <a href="#"><CheckCircle2 size={18}/>Routines</a>
        <a href="#"><ListTodo size={18}/>Tasks</a>
        <a href="#"><Inbox size={18}/>Inbox</a>
      </nav>
    </div>
  );
}
