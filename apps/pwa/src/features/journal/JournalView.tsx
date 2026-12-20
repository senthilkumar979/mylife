"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow, todayLocalDate } from "@/lib/dates";
import { portableInput } from "@/lib/records/portable";
import { portableRecords, portableValue, textOf } from "@/lib/records/query";

export function JournalView() {
  const { records, save } = useWorkspace();
  const today = todayLocalDate();
  const entries = portableRecords(records, "dailyReflections");
  const existing = entries.find(item => textOf(portableValue(item).localDate, item.remoteId) === today);
  const current = existing ? portableValue(existing) : {};
  const [reflection, setReflection] = useState(textOf(current.reflection, textOf(current.notes)));
  const [gratitude, setGratitude] = useState(textOf(current.gratitude));
  const [achievements, setAchievements] = useState(textOf(current.achievements));
  const [lessons, setLessons] = useState(textOf(current.lessons));
  useEffect(() => {
    if (!existing) return;
    const value = portableValue(existing);
    setReflection(textOf(value.reflection, textOf(value.notes)));
    setGratitude(textOf(value.gratitude));
    setAchievements(textOf(value.achievements));
    setLessons(textOf(value.lessons));
  }, [existing]);

  async function saveEntry() {
    await save(portableInput("dailyReflections", {
      id: today, localDate: today, reflection, gratitude, achievements, lessons, notes: reflection, updatedAt: isoNow(), createdAt: current.createdAt ?? isoNow()
    }));
  }

  return (
    <>
      <PageHeader eyebrow={today} title="A quiet daily journal." />
      <section className="panel panel-pad">
        <form className="form-grid" onSubmit={event => { event.preventDefault(); void saveEntry(); }}>
          <label>Reflection<textarea value={reflection} onChange={event => setReflection(event.target.value)} /></label>
          <label>Gratitude<textarea value={gratitude} onChange={event => setGratitude(event.target.value)} /></label>
          <label>Achievements<textarea value={achievements} onChange={event => setAchievements(event.target.value)} /></label>
          <label>Lessons<textarea value={lessons} onChange={event => setLessons(event.target.value)} /></label>
          <button className="primary-button" type="submit">Save today’s entry</button>
        </form>
        {entries.length === 0 ? <EmptyState title="No journal entries yet." action="Write today’s reflection to start a private log." /> : (
          <div className="list" style={{ marginTop: 16 }}>{entries.map(item => {
            const value = portableValue(item);
            return <div className="row" key={item.id}><div className="row-main"><div className="row-title">{textOf(value.localDate, item.remoteId)}</div><div className="row-meta">{textOf(value.reflection, textOf(value.notes, "Saved entry"))}</div></div></div>;
          })}</div>
        )}
      </section>
    </>
  );
}
