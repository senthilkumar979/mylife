# MyLife PWA Visual Redesign Specification

**Status:** Phase 0 audit complete; implementation specification ready for review  
**Target:** `apps/pwa` only  
**Reference:** User-provided Japanese-inspired visual direction  
**Baseline branch:** `main`

## 1. Scope and non-goals

This redesign applies to the existing MyLife PWA companion. It does not redesign or modify the native Expo/iOS app, WidgetKit extension, SQLite schema, Firebase data model, Cloud Functions, Firestore rules, sync engine, authentication, backup or export formats.

The existing PWA routes and features remain in scope. This is a visual and interaction redesign of existing capabilities, not approval to add new product modules or expand v1 into a full project-management product.

The reference direction is interpreted as a calm Japanese seasonal aesthetic: restrained landscape artwork, warm paper-like surfaces, soft natural accents, clear typography and thoughtful spacing. The current PWA design-system requirements remain binding for usability: compact headings, neutral surfaces, practical desktop workspace, legible records, accessible controls and deliberate dark mode. Decorative artwork must not displace useful information or make the PWA feel like a marketing landing page.

## 2. Repository and architecture audit

### 2.1 Repository facts

- Repository: `senthilkumar979/mylife`
- Default branch: `main`
- PWA: Next.js 15 App Router, React 19, TypeScript
- PWA location: `apps/pwa`
- Local browser persistence: Dexie / IndexedDB
- Cross-device and family sync: Firebase / Firestore
- UI styling: CSS modules by file/global stylesheets and central CSS variables; no component styling framework is required for this work.
- Icons: `lucide-react`
- Existing routes are documented in `apps/pwa/README.md`.

### 2.2 Architectural boundaries

The native application in `apps/mobile` remains local-first and SQLite-backed. The PWA is a separately approved Firebase-backed companion. Do not move PWA logic into the native app or introduce PWA dependencies into native code.

Preserve:
- Two-member household and existing member/device identity model.
- Personal versus family record scope.
- Personal-only routine records and completion history.
- Dexie local-first writes, pending-write retry, Firestore snapshots and conflict handling.
- Existing import/export envelope and validation.
- Existing reminder and FCM registration behaviour.
- Existing route URLs and legacy hash redirects.
- Existing service-worker, manifest and install behaviour.

### 2.3 Existing PWA routes

| Route | Current responsibility | Redesign direction |
|---|---|---|
| `/today` | Greeting, routine progress, due tasks, goals, capture inbox, reminders, life shortcuts | Main visual landing page; calm seasonal header, compact daily summary and actionable sections |
| `/tasks` | Quick task list and task editing | Clear today/upcoming/completed task workspace; keep task model lightweight |
| `/inbox` | Captured thoughts awaiting processing | Quiet inbox / capture triage; preserve processing and conversion flows |
| `/routines` | Personal routines and completion history | Habit/routine cards with schedule, completion and history; no family scope |
| `/goals` | Personal milestones | Goal list and progress with clear dates/status; no decorative unsupported metrics |
| `/reading` | Reading tracker | Book library, reading progress, sessions and notes |
| `/finance` | Lightweight income/expense ledger | Legible transactions, budgets and spending summaries; no investment tracking or bank sync |
| `/notes` | Personal notes | Searchable, scannable notes workspace |
| `/journal` | Private daily reflection | More editorial/paper-like treatment while retaining fast entry and private semantics |
| `/reminders` | Family reminder management | Clear schedule and status list; communicate best-effort delivery accurately |
| `/family` | Household members, device pairing/management | Functional settings workspace; security-sensitive actions remain explicit |
| `/settings` | Appearance, data, widgets and configuration | Grouped settings with clear labels, system/light/dark support |
| `/more` | Mobile navigation entry to secondary areas | Keep route and current navigation behaviour; refine grouping and labels only if route-safe |

No new route is introduced by this specification.

## 3. Current UI structure

The PWA already has a routed application shell:
- `AppShell` provides sidebar, search/command palette, global Capture action, sync status, notice banner and mobile navigation.
- `nav.ts` defines Today, Tasks, Inbox and Routines as primary navigation; Goals, Reading, Finance, Notes, Journal, Reminders, Family and Settings are secondary.
- `TodayView` composes TodayHero, due tasks, routines, goals, life shortcuts, capture inbox and reminders using live workspace records.
- `tokens.css` centralises light/dark semantic palettes, typography, spacing, radii, focus and elevation.
- CSS is split across `globals.css`, `tokens.css`, `shell.css`, `components.css`, `pages.css` and `crm.css`.

The current Today view already uses real record-derived counts and empty states. Preserve this data-driven behaviour; do not replace it with static mock cards.

## 4. Design direction

### 4.1 Visual concept

Adopt a restrained Japanese-inspired editorial aesthetic across the PWA:
- Seasonal Japanese landscape illustrations as optional contextual accents, especially on Today.
- Warm, paper-inspired neutrals balanced with the existing cool neutral workspace.
- Sakura, muted sage, sky and indigo as supporting accents, used sparingly.
- Clear typography hierarchy, compact labels and calm whitespace.
- Subtle borders and low-elevation surfaces.
- Small, purposeful transitions only; respect reduced-motion preferences.
- Consistent light and dark themes.

Do not copy the previous concept's arbitrary colour swatches directly into components. Add semantic tokens centrally and document their contrast and dark-mode equivalents before use.

### 4.2 Balance between visual identity and usability

The PWA Design System currently specifies a CRM-inspired workspace: neutral surfaces, compact headings, information-dense records and steel-blue interaction. The requested redesign should soften that identity rather than discard its operational strengths.

Recommended treatment:
- Today: strongest seasonal illustration and editorial atmosphere, limited to a contained header/hero region.
- Functional modules: primarily neutral surfaces, with subtle seasonal details, feature accents and consistent component styling.
- Forms, tables, transactions, task lists and settings: prioritise clarity and density over decoration.
- Dark mode: use tonal illustration treatments or omit decorative imagery where contrast or legibility is compromised.

Avoid full-bleed gradient heroes, ambient blurred colour fields, oversized display typography, excessive pills, decorative charts without data, emoji-as-icons and heavy animation. Use Lucide icons already installed.

### 4.3 Proposed PWA semantic token additions

These are design proposals, not yet implemented values:
- `--paper`: warm neutral page/surface option.
- `--paper-muted`: subdued warm surface.
- `--sakura` / `--sakura-soft`: restrained accent for highlights only.
- `--landscape-overlay`: readable text overlay for hero artwork.
- `--illustration-radius`: shared image corner treatment if needed.

Existing `--canvas`, `--surface`, `--ink`, `--muted`, `--line`, feature accents, spacing, radius and focus tokens remain the foundation. Add dark-mode equivalents. Do not introduce hard-coded colour values into individual page components.

### 4.4 Typography and imagery

Keep the system sans-serif stack for fast rendering and consistent cross-platform layout. Do not add a remote font dependency. Use the existing display hierarchy and serif fallback only where it improves editorial character without reducing legibility.

Prefer a small set of optimised, locally hosted illustrations with documented licence/provenance. Do not use remote hotlinked images. Do not add large video backgrounds. Provide meaningful alt text for informative imagery and empty alt text for purely decorative artwork.

## 5. Shared component and shell changes to evaluate

Inspect and evolve existing components before creating replacements:
- `AppShell`, `Sidebar`, `nav.ts`: refine navigation presentation and active state while preserving all destinations, keyboard command palette, collapsed sidebar and mobile navigation.
- `PageHeader`: standardise page title, supporting text and primary action.
- `Group`: consistent section headers and content surfaces.
- `EmptyState`: useful next action and clear explanation.
- `NoticeBanner`: accessible sync/error messaging.
- `ProgressBar` and `ProgressRing`: preserve text/numeric context; never rely on colour alone.
- `Sheet` and `ConfirmDialog`: consistent form and destructive-action presentation.
- `TodayHero` and `TodayLifeTiles`: redesign within current data and navigation contracts.

Do not create a second design system or parallel primitives.

## 6. Per-route implementation requirements

### Today
- Keep the live greeting, date, routine completion, due-task count and existing sections.
- Introduce a contained seasonal visual header with readable text and a calm greeting.
- Keep routine progress and tasks visible without scrolling excessively on common desktop and iPhone sizes.
- Preserve due/overdue distinction, completion controls, capture action, goals, inbox and reminders.
- Design meaningful empty states; do not fabricate counts or upcoming events.

### Tasks and Inbox
- Keep task capture/edit/complete and capture processing flows.
- Improve grouping, scanning, status hierarchy and keyboard/touch interactions.
- Do not add projects, subtasks, dependencies, Kanban or team task management.

### Routines
- Preserve personal-only scope, schedules, completion records and streak/history logic.
- Make today's due/completed state immediately understandable.
- Do not imply exact-time notification guarantees.

### Goals, Reading, Finance, Notes and Journal
- Retain current domain fields and operations.
- Use feature accents consistently, not separate visual themes.
- Prioritise readable lists, progress and entry flows.
- Finance remains a lightweight ledger; investment tracking and bank sync remain out of scope.
- Journal can use a warmer editorial surface without compromising entry speed.

### Reminders, Family and Settings
- Keep device/member pairing and security-sensitive actions explicit.
- Make reminder status and best-effort delivery limitations clear.
- Keep appearance settings compatible with system/light/dark modes.
- Do not alter identity, access or data-scope semantics.

## 7. Responsive behaviour

### Desktop
- Retain persistent sidebar and workspace layout.
- Keep useful information density and align content to existing page maximum width.
- Use seasonal artwork only in a bounded region; avoid consuming excessive vertical space.
- Keep search and global capture accessible.

### Tablet
- Preserve collapsible navigation.
- Use two-column layouts only where content remains readable.
- Avoid narrow multi-column transaction or record rows.

### Mobile / iPhone PWA
- Preserve bottom navigation and safe-area handling.
- Use single-column content and touch-friendly controls.
- Keep global capture reachable without obscuring content.
- Avoid horizontal overflow and fixed-height text containers.
- Support larger text and keyboard-visible states.

## 8. Accessibility and interaction requirements

- Minimum 44px-equivalent primary touch targets.
- Visible keyboard focus and logical focus order.
- Semantic labels for icon-only buttons.
- Sufficient contrast in light and dark themes.
- Status communicated with text/shape as well as colour.
- Respect `prefers-reduced-motion`.
- Loading, empty, error, success, disabled and long-content states designed intentionally.
- Preserve keyboard shortcut behaviour and provide a non-keyboard path.

## 9. Implementation phases

1. **Phase 0 — Audit and specification (this document):** inventory routes, shell, tokens, components, feature boundaries and architecture constraints.
2. **Phase 1 — Design-system foundation:** refine PWA semantic tokens, typography, surfaces, illustration handling and shared primitives. No data or domain changes.
3. **Phase 2 — Today dashboard:** redesign TodayHero, TodayLifeTiles and TodayView composition using live records.
4. **Phase 3 — Functional modules:** update Tasks, Inbox, Routines, Goals, Reading, Finance, Notes and Journal.
5. **Phase 4 — Household and settings:** update Reminders, Family and Settings; verify pairing, device management and appearance controls.
6. **Phase 5 — Responsive/accessibility/regression:** verify desktop, tablet and iPhone layouts, theme switching, offline behaviour, sync and all existing routes.

Use focused pull requests. Recommended sequence: design tokens/shared primitives; Today; core personal modules; family/settings; regression polish. Do not combine visual work with database, security-rule or sync refactors.

## 10. Verification and definition of done

For each phase:
- Review full changed files and imports.
- Run `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build` from `apps/pwa` when environment permits.
- Run Firestore rules tests if data access or rules are touched.
- Verify route navigation, command palette, capture, sync status, empty/error states and dark mode.
- Test offline local writes and reconnect/sync without changing the sync implementation.
- Check responsive layouts, keyboard navigation, focus, larger text and reduced motion.
- Review screenshots on a physical iPhone before design approval.
- Never mark device-only checks complete without physical-device evidence.

## 11. Phase 0 findings and known constraints

- The PWA already has a routed shell and broad module coverage; the earlier assumption that it needs a new application shell is incorrect.
- The PWA is not Next.js plus Dexie plus Firebase as a hypothetical future stack; those technologies are already present.
- The current design system explicitly requires a practical workspace and neutral surfaces. The requested aesthetic must be introduced as a controlled visual refinement.
- Existing CSS contains ambient blurred decorative elements; the design-system guidance says to avoid ambient blurred colour fields. Evaluate and remove these during the shell refresh if they are still active.
- Existing TodayHero is data-driven and compact; preserve its live data contract.
- The previous audit document reports current feature status and known production gates. This redesign does not resolve App Check, anonymous identity recovery, attachment storage, billing/monitoring or physical-device notification/sync gates.
- The native app and WidgetKit are explicitly out of scope.

## 12. Sources inspected

- `AGENTS.md`
- `README.md`
- `docs/AI_DESIGN_PRINCIPLES.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/PRD.md`
- `docs/ARCHITECTURE.md`
- `docs/PWA_ARCHITECTURE.md`
- `docs/PWA_AUDIT.md`
- `apps/pwa/README.md`
- `apps/pwa/package.json`
- `apps/pwa/src/app/tokens.css`
- `apps/pwa/src/app/globals.css`
- `apps/pwa/src/app/shell.css`
- `apps/pwa/src/app/components.css`
- `apps/pwa/src/app/pages.css`
- `apps/pwa/src/components/shell/AppShell.tsx`
- `apps/pwa/src/components/shell/nav.ts`
- `apps/pwa/src/features/today/TodayView.tsx`
- `apps/pwa/src/features/today/TodayHero.tsx`
- `apps/pwa/src/features/today/TodayLifeTiles.tsx`
- Route files under `apps/pwa/src/app`.

---
**Phase 0 outcome:** The existing PWA has been inventoried and its constraints documented. No application code, native app code, data model, security rules or runtime behaviour has been changed.
