"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Maximize2, X } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { Group } from "@/components/ui/Group";
import { CheckButton } from "@/components/ui/CheckButton";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { TodayHero } from "@/features/today/TodayHero";
import { KoiPond } from "@/features/today/KoiPond";
import { AmbientMusicPlayer } from "@/features/today/AmbientMusicPlayer";
import { TodayLifeTiles } from "@/features/today/TodayLifeTiles";
import { useCapture } from "@/features/capture/CaptureProvider";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { formatLongDate, isDueTodayOrOverdue, isoNow, todayLocalDate } from "@/lib/dates";
import { greetingForHour } from "@/lib/greeting";
import { boolOf, numberOf, portableRecords, portableValue, recordsOfKind, textOf } from "@/lib/records/query";
import { dueRoutines, isCompletedOn } from "@/lib/routines/progress";
import { toggleRoutineCompletion } from "@/lib/routines/toggle";

export function TodayView() {
  const { profile, records, reminders, save, remove } = useWorkspace();
  const { openCapture } = useCapture();
  const [ambientOpen, setAmbientOpen] = useState(false);
  const [ambientNow, setAmbientNow] = useState(() => new Date());
  const today = todayLocalDate();
  const tasks = recordsOfKind(records, "task").filter(item => !boolOf(item.data.isCompleted) && isDueTodayOrOverdue(item.data.dueDate ?? today, today));
  const routines = profile ? dueRoutines(records, today, profile.memberId) : [];
  const done = routines.filter(item => isCompletedOn(records, item, today)).length;
  const inbox = recordsOfKind(records, "capture").filter(item => (item.data.status ?? "inbox") === "inbox");
  const upcoming = reminders.filter(item => item.status === "pending").sort((a, b) => a.dueAtMs - b.dueAtMs).slice(0, 4);
  const goals = portableRecords(records, "personalMilestones").slice(0, 2);

  useEffect(() => {
    if (!ambientOpen) return;
    const update = () => setAmbientNow(new Date());
    update();
    const clock = window.setInterval(update, 30_000);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAmbientOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearInterval(clock);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [ambientOpen]);

  return (
    <>
      <div className="today-ambient-action">
        <button className="ambient-launch" type="button" onClick={() => setAmbientOpen(true)} aria-haspopup="dialog">
          <Maximize2 size={15} aria-hidden="true" /> Ambient mode
        </button>
      </div>
      {!ambientOpen ? <KoiPond routinesDone={done} routinesTotal={routines.length} /> : null}
      <TodayHero date={formatLongDate()} greeting={`${greetingForHour(new Date().getHours())}${profile ? `, ${profile.displayName}` : ""}.`} done={done} total={routines.length} taskCount={tasks.length} />
      <div className="today-grid">
        <Group title="Due today" tone="indigo" action={<Link className="text-button" href="/tasks">Tasks</Link>}>
          {tasks.length === 0 ? <EmptyState title="Nothing due" action="Tasks for today will land here." /> : tasks.map(item => {
            const due = textOf(item.data.dueDate);
            const overdue = Boolean(due && due < today);
            return (
              <div className="row" key={item.id}>
                <CheckButton done={false} label={`Complete ${textOf(item.data.title, "task")}`} onToggle={() => void save({ id: item.remoteId, kind: "task", scope: item.scope, data: { ...item.data, isCompleted: true, completedAt: isoNow(), updatedAt: isoNow() } })} />
                <div className="row-main"><div className="row-title">{textOf(item.data.title, "Task")}</div><div className="row-meta">{due || "No date"} · {textOf(item.data.priority, "normal")}</div></div>
                <span className={`badge ${overdue ? "fern" : due ? "steel" : ""}`}>{!due ? "Anytime" : overdue ? "Overdue" : "Today"}</span>
              </div>
            );
          })}
        </Group>
        <Group title="My routines" tone="sage" action={<Link className="text-button" href="/routines">All</Link>}>
          {routines.length === 0 ? <EmptyState title="No routines today" action="Add a rhythm you want to keep." cta={<Link className="text-button" href="/routines">Add a routine</Link>} /> : routines.map(item => {
            const complete = isCompletedOn(records, item, today);
            return (
              <div className="row" key={item.id}>
                <CheckButton done={complete} label={`${complete ? "Undo" : "Complete"} ${textOf(item.data.name, "routine")}`} onToggle={() => void toggleRoutineCompletion({ memberId: profile?.memberId ?? "", records, routine: item, localDate: today, save, remove })} />
                <div className="row-main"><div className={`row-title ${complete ? "done-text" : ""}`}>{textOf(item.data.name, "Routine")}</div></div>
                <span className={`badge ${complete ? "sage" : "indigo"}`}>{complete ? "Done" : "Due"}</span>
              </div>
            );
          })}
        </Group>
      </div>
      {goals.length > 0 ? <Group title="Goals" tone="plum" action={<Link className="text-button" href="/goals">All</Link>}>{goals.map(item => { const value = portableValue(item); const progress = numberOf(value.progress); const target = numberOf(value.target, 100) || 100; return <div className="row" key={item.id}><div className="row-main"><div className="row-title">{textOf(value.title, "Goal")}</div><div className="row-meta">{progress}/{target}</div><ProgressBar value={(progress / target) * 100} label={`${textOf(value.title, "Goal")} progress`} tone="plum" /></div></div>; })}</Group> : null}
      <TodayLifeTiles />
      {inbox.length > 0 ? <Group title="On your mind" tone="steel" action={<Link className="text-button" href="/inbox">See all</Link>}>{inbox.slice(0, 3).map(item => <div className="row" key={item.id}><div className="row-main"><div className="row-title">{textOf(item.data.content)}</div><div className="row-meta">{item.scope}</div></div></div>)}</Group> : <Group title="On your mind" tone="steel"><EmptyState title="A clear mind starts here." action="Capture a thought before it fades." cta={<button className="text-button" type="button" onClick={openCapture}>Capture something</button>} /></Group>}
      <Group title="Reminders" tone="fern" action={<Link className="text-button" href="/reminders">All</Link>}>
        {upcoming.length === 0 ? <EmptyState title="No upcoming reminders" /> : upcoming.map(item => (
          <div className="row" key={item.id}><div className="row-main"><div className="row-title">{item.title}</div><div className="row-meta">{new Date(item.dueAtMs).toLocaleString()}</div></div></div>
        ))}
      </Group>

      {ambientOpen ? (
        <section className="ambient-screen" role="dialog" aria-modal="true" aria-label="MyLife ambient mode">
          <div className="ambient-topbar">
            <div className="ambient-brand"><span>MYLIFE</span><span>A little space to breathe</span></div>
            <button className="ambient-exit" type="button" autoFocus onClick={() => setAmbientOpen(false)} aria-label="Exit ambient mode"><X size={20} /> <span>Exit</span></button>
          </div>
          <div className="ambient-main">
            <div className="ambient-clock" aria-live="off">
              <time>{ambientNow.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
              <span>{ambientNow.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
            </div>
            <div className="ambient-pond"><KoiPond routinesDone={done} routinesTotal={routines.length} /></div>
            <div className="ambient-summary">
              <div><strong>{done}<span> / {routines.length}</span></strong><small>Daily rhythms</small></div>
              <div><strong>{tasks.length}</strong><small>Tasks to focus on</small></div>
              <div><strong>{upcoming.length}</strong><small>Upcoming reminders</small></div>
            </div>
            <p className="ambient-quote">Move gently. Make today count.</p>
            <AmbientMusicPlayer />
          </div>
          <span className="ambient-hint">Press Esc to return to MyLife</span>
        </section>
      ) : null}
    </>
  );
}
