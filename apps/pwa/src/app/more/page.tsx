"use client";

import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { accountNav, lifeNav, type NavItem } from "@/components/shell/nav";

function LifeCard({ item }: { item: NavItem }) {
  return (
    <Link className={`shortcut-card tone-${item.accent}`} href={item.href}>
      <span className={`icon-tile tone-${item.accent}`}><item.icon size={18} /></span>
      <strong>{item.label}</strong>
      <span>{item.detail}</span>
    </Link>
  );
}

export default function MorePage() {
  return (
    <>
      <PageHeader eyebrow="Your space" title="Life" status="Goals, reading, money, notes, and the rest of your day." />
      <div className="shortcut-grid">
        {lifeNav.map(item => <LifeCard key={item.href} item={item} />)}
        {accountNav.map(item => <LifeCard key={item.href} item={item} />)}
      </div>
    </>
  );
}
