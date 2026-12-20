# MyLife AI Design & Implementation Principles

> Mandatory working instructions for AI coding agents and AI-assisted contributors. Read this document together with [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), [PRD.md](PRD.md), and [ARCHITECTURE.md](ARCHITECTURE.md) before changing product UI or interaction behaviour.

## 1. Product quality bar

Design and implement MyLife as a premium, iPhone-first personal product. Aim for the craft, coherence, accessibility and interaction quality associated with the best Apple-platform apps. Do not claim or imply that an award is guaranteed.

A screen is not complete because it renders or passes typecheck. It must solve the user's task clearly, behave correctly, handle edge states, respect accessibility and fit the shared visual language.

## 2. Source-of-truth order

When instructions conflict, follow this order:
1. Explicit user requirements for the current task.
2. Product scope and constraints in `docs/PRD.md`.
3. Architecture and data ownership in `docs/ARCHITECTURE.md`.
4. Shared visual rules in `docs/DESIGN_SYSTEM.md`.
5. This AI contributor guide.
6. Existing implementation, which may be incomplete or inconsistent.

Do not silently expand v1 scope, introduce a backend, cloud database, authentication, Android support or a full task/project manager.

## 3. Mandatory design workflow

Before editing a screen:
- Inspect the current screen, navigation, shared components, tokens and relevant data/repository APIs.
- Identify the user's primary task and the one most important action.
- Reuse existing tokens and components; propose a token/component addition only when a real reusable need exists.
- Consider loading, empty, error, success, disabled, long-content and keyboard states.
- Consider compact iPhone sizes, safe areas, scrolling and larger accessibility text.
- Preserve offline-first behaviour and user-owned data.
- Keep UI presentation separate from database/repository logic.

After editing:
- Review the full changed files and imports.
- Run typecheck, lint and tests when the environment permits.
- If device execution is unavailable, state that explicitly; never claim visual or runtime validation.
- Ask for screenshot review on a physical iPhone before declaring the screen design-approved.

## 4. Visual language

Use `apps/mobile/src/design/tokens.ts` as the source for colours, spacing and radii. Do not introduce arbitrary hex colours in screens when a semantic token exists.

Core identity:
- Deep indigo for brand structure and high-contrast hero surfaces.
- Violet for knowledge, capture and primary interactive emphasis.
- Coral for moments that deserve attention and positive momentum.
- Emerald for completion and healthy progress.
- Amber for milestones and caution/attention.

Colour must carry meaning. Do not use every accent on every screen. Each screen should have one dominant accent and a restrained supporting palette.

Use strong typography hierarchy, deliberate whitespace, consistent radii, subtle borders and restrained elevation. Avoid generic template layouts, excessive pills, excessive gradients, decorative charts without data, emoji as a substitute for icons, and visual noise.

## 5. Interaction and usability

- Make the primary action obvious and easy to reach.
- Keep frequent actions fast; do not bury them in multi-step forms.
- Use progressive disclosure for secondary settings.
- Give immediate, understandable feedback for state changes.
- Prevent accidental destructive actions and provide a recovery path where possible.
- Do not use colour alone to communicate state.
- Respect native iOS navigation, gestures, keyboard dismissal and system conventions.
- Use motion only when it clarifies hierarchy or state; respect Reduce Motion.
- Do not add haptics, animation or dependencies without a clear user benefit and compatibility review.

## 6. Accessibility

- Use semantic accessibility roles, labels and selected/disabled states.
- Maintain readable contrast for text and controls.
- Aim for at least 44×44 pt touch targets for primary interactive elements.
- Support Dynamic Type without clipped text or inaccessible fixed heights.
- Ensure VoiceOver reading order is logical.
- Provide text or shape cues in addition to colour.
- Respect system appearance and reduced-motion preferences.
- Test with larger text and VoiceOver before calling a screen complete.

## 7. Data and engineering constraints

- SQLite in persistent app storage remains the local source of truth.
- Do not store product data only in component state.
- Keep widgets read-only and use the agreed App Group snapshot architecture.
- Do not introduce cloud sync, authentication or server dependencies in v1.
- Do not use mock or fabricated data in production UI. If a feature has no records, design a purposeful empty state.
- Use parameterised SQL and existing repository conventions.
- Do not change schema or data semantics as a side effect of visual work.
- Keep secrets out of logs, source control and ordinary preferences.
- Do not claim backup, notification, widget refresh or background execution guarantees that iOS does not provide.

## 8. Code quality

- TypeScript strictness and explicit domain types are expected.
- Prefer small, composable components with clear responsibilities.
- Keep tokens centralised; avoid duplicate style constants.
- Avoid unnecessary dependencies and abstractions.
- Preserve existing behaviour unless the task explicitly changes it.
- Do not use `any` to bypass a typing problem.
- Do not suppress errors or silently swallow failed operations.
- Do not mark checklist items complete without evidence.
- Keep commits and pull requests focused and describe unverified work honestly.

## 9. Widget design

Widgets are a first-class MyLife surface, not a miniature app screen. Design for glanceability, clear hierarchy, limited interaction and the actual WidgetKit family constraints. Use concise content, meaningful progress and strong legibility. Do not promise live or exact-time updates.

## 10. Definition of done

A UI change is ready for review only when:
- It follows the product scope and shared design system.
- Primary and secondary flows work with real local data.
- Loading, empty, error and disabled states are intentional.
- Layout adapts to supported iPhone sizes and larger text.
- Accessibility labels, contrast and touch targets have been considered.
- No fake data, unapproved backend or unnecessary dependency was added.
- Typecheck/tests have been run where possible and results are reported accurately.
- Physical-device screenshots have been reviewed before design approval.

When evidence is missing, label the work as an implementation draft, not production-ready.


## PWA-specific architecture exception

The no-backend and SQLite-only requirements above apply to the native v1 app in `apps/mobile`. The user has explicitly approved a separate Firebase-backed web companion under `apps/pwa` for two-member family sharing and multi-device synchronization. Keep that implementation isolated from the native app. Follow `docs/PWA_ARCHITECTURE.md` for PWA identity, security, sync, notifications and Scriptable boundaries.
