"use client";

import { useState, type FormEvent } from "react";
import { Group } from "@/components/ui/Group";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import { isoNow } from "@/lib/dates";
import { portableInput } from "@/lib/records/portable";
import { portableRecords, portableValue, textOf } from "@/lib/records/query";

export function FinanceCategoriesSettings() {
  const { records, save, setNotice } = useWorkspace();
  const [name, setName] = useState("");
  const categories = portableRecords(records, "expenseCategories").filter(item => item.scope === "family");
  const personalCategories = portableRecords(records, "expenseCategories").filter(item => item.scope === "personal" && portableValue(item).isArchived !== true && !categories.some(shared => textOf(portableValue(shared).name).toLocaleLowerCase() === textOf(portableValue(item).name).toLocaleLowerCase()));

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    if (categories.some(item => textOf(portableValue(item).name).toLocaleLowerCase() === cleanName.toLocaleLowerCase())) {
      setNotice({ kind: "error", text: "A Finance category with that name already exists." });
      return;
    }
    const saved = await save(portableInput("expenseCategories", {
      id: crypto.randomUUID(),
      name: cleanName,
      isArchived: false,
      createdAt: isoNow()
    }, "family"));
    if (saved) {
      setName("");
      setNotice({ kind: "success", text: `${cleanName} is now shared with everyone in this family.` });
    }
  }

  async function setArchived(item: (typeof categories)[number], archived: boolean) {
    const value = portableValue(item);
    await save(portableInput("expenseCategories", { ...value, isArchived: archived, updatedAt: isoNow() }, "family"));
  }

  async function shareExisting(item: (typeof personalCategories)[number]) {
    const value = portableValue(item);
    const cleanName = textOf(value.name).trim();
    if (!cleanName) return;
    if (categories.some(shared => textOf(portableValue(shared).name).toLocaleLowerCase() === cleanName.toLocaleLowerCase())) {
      setNotice({ kind: "info", text: `${cleanName} is already shared with this family.` });
      return;
    }
    const saved = await save(portableInput("expenseCategories", {
      ...value,
      id: crypto.randomUUID(),
      name: cleanName,
      isArchived: false,
      createdAt: isoNow()
    }, "family"));
    if (saved) setNotice({ kind: "success", text: `${cleanName} is now shared with everyone in this family.` });
  }

  return (
    <Group title="Finance categories" tone="steel">
      <form className="row category-create" onSubmit={event => void addCategory(event)}>
        <label className="row-main">Category name<input value={name} onChange={event => setName(event.target.value)} maxLength={60} placeholder="e.g. Groceries" /></label>
        <button className="primary-button" type="submit" disabled={!name.trim()}>Add category</button>
      </form>
      <p className="category-settings-hint">Categories are shared with everyone in this family.</p>
      {categories.map(item => {
        const value = portableValue(item);
        const archived = value.isArchived === true;
        return (
          <div className={`row ${archived ? "category-archived" : ""}`} key={item.id}>
            <div className="row-main"><div className="row-title">{textOf(value.name, "Category")}</div><div className="row-meta">{archived ? "Archived · hidden from new entries" : "Available in Finance"}</div></div>
            <button className="text-button" type="button" onClick={() => void setArchived(item, !archived)}>{archived ? "Restore" : "Archive"}</button>
          </div>
        );
      })}
      {categories.length === 0 ? <p className="category-settings-hint">Add the first category here to make it available to all family members in Finance.</p> : null}
      {personalCategories.length > 0 ? <>
        <h3 className="category-settings-subhead">Your existing categories</h3>
        <p className="category-settings-hint">Share any categories you created before family-wide categories were added.</p>
        {personalCategories.map(item => <div className="row" key={item.id}><div className="row-main"><div className="row-title">{textOf(portableValue(item).name, "Category")}</div><div className="row-meta">Only visible to you</div></div><button className="secondary-button" type="button" onClick={() => void shareExisting(item)}>Share with family</button></div>)}
      </> : null}
    </Group>
  );
}
