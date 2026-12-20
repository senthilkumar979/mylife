"use client";

import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { moreNav } from "@/components/shell/nav";

export default function MorePage() {
  return (
    <>
      <PageHeader eyebrow="More" title="The rest of MyLife." />
      <section className="panel panel-pad list">
        {moreNav.map(item => <Link key={item.href} className="nav-item" href={item.href}><item.icon size={17} />{item.label}</Link>)}
      </section>
    </>
  );
}
