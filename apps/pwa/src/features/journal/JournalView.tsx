"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Group } from "@/components/ui/Group";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { formatLongDate, isoNow, todayLocalDate } from "@/lib/dates";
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

  const history = entries.filter(item => textOf(portableValue(item).localDate, item.remoteId) !== today);

  return (
    <div className="module-page module-page--journal">
      <PageHeader eyebrow={formatLongDate()} title="Journal" status="A private page for what stayed with you." />
      <div className="journal-paper">
        <Group title="Today" tone="plum">
          <form className="form-stack journal-body pad-block" onSubmit={event => { event.preventDefault(); void saveEntry(); }}>
            <label>Reflection<textarea value={reflection} onChange={event => setReflection(event.target.value)} placeholder="What stayed with you today?" /></label>
            <label>Gratitude<textarea value={gratitude} onChange={event => setGratitude(event.target.value)} /></label>
            <label>What went well<textarea value={achievements} onChange={event => setAchievements(event.target.value)} /></label>
            <label>Lessons<textarea value={lessons} onChange={event => setLessons(event.target.value)} /></label>
            <button className="primary-button wide" type="submit">Save today</button>
          </form>
        </Group>
      </div>
      {history.length === 0 ? <EmptyState title="No earlier entries" action="Today’s page is the start of a private log." /> : (
        <Group title="Earlier" tone="plum">{history.map(item => {
          const value = portableValue(item);
          return <div className="row" key={item.id}><div className="row-main"><div className="row-title">{textOf(value.localDate, item.remoteId)}</div><div className="row-meta">{textOf(value.reflection, textOf(value.notes, "Saved entry"))}</div></div></div>;
        })}</Group>
      )}
    </div>
  );
}
