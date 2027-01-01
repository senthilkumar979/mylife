# MyLife Design System v1

## Product design ambition

MyLife should feel like a carefully crafted premium iOS product: expressive, calm, clear, personal and exceptionally usable. The ambition is to meet the quality bar associated with leading Apple-platform apps and design awards; no award outcome is implied or guaranteed.

## Design principles

1. Clarity before decoration: the most important action and current state must be immediately obvious.
2. Colour with meaning: feature accents communicate context and state, not arbitrary decoration.
3. Calm density: use strong hierarchy, generous spacing and progressive disclosure.
4. Native behaviour: respect iOS safe areas, Dynamic Type, VoiceOver, keyboard behaviour, system gestures and platform conventions.
5. Motion with purpose: transitions and feedback should explain state changes, never delay routine tasks.
6. Widget parity: widgets receive the same design attention as in-app screens, within WidgetKit constraints.
7. Accessibility is a design requirement: contrast, touch targets, labels, reduced motion and non-colour status cues.
8. Light and dark appearances must both be deliberately designed and tested.

## Initial visual tokens

The first implementation uses a light canvas and a deep indigo identity, with feature accents:

| Token | Value | Intended use |
|---|---|---|
| Ink | #20233D | Primary identity, headings, navigation |
| Canvas | #F5F5FA | App background |
| Coral | #F16B73 | Quick actions and emphasis |
| Violet | #8067E8 | Capture, knowledge and primary action accent |
| Emerald | #29A889 | Completion and positive progress |
| Amber | #E8A936 | Milestones and attention |
| Text muted | #777A91 | Secondary labels |
| Surface | #FFFFFF | Cards and form surfaces |

The initial token module is `apps/mobile/src/design/tokens.ts`. Screen-level styles are being migrated to consume shared tokens; avoid introducing new arbitrary hex values.

## PWA visual system

The web companion under `apps/pwa` uses a separate palette drawn from [Coolors](https://coolors.co/79b473-70a37f-41658a-414073-4c3957). Native tokens stay unchanged.

| Token | Value | Intended use |
|---|---|---|
| Sage | #79B473 | Routines, finance, completion |
| Fern | #70A37F | Reminders, budgets, secondary growth |
| Steel | #41658A | Today, capture, reading, inbox |
| Indigo | #414073 | Tasks, notes, settings |
| Plum | #4C3957 | Journal, goals, family |

Sage and fern are light, so text on those fills uses ink. Steel, indigo, and plum take light text. Dark mode lightens the same five hues so they stay readable on a plum-black canvas (`#16121A`).

PWA tokens live in `apps/pwa/src/app/tokens.css`. Display type is Fraunces; UI type is Plus Jakarta Sans.

Layout uses an 8-point grid: spacing 8 / 16 / 24 / 32 / 40 / 48 / 64, with 4 as a half-step. Type scale is 12 / 14 / 16 / 20 / 24 / 32 / 40 / 48. Today and Routines use a full-bleed hero across the main column, with ambient sage, steel, and plum light behind the shell. Each screen keeps one dominant accent for atmosphere, active navigation, and the primary action.

## Component and interaction standards

- Cards: consistent corner radius, subtle borders, deliberate elevation only when it improves hierarchy.
- Inputs: visible labels, clear focus state, useful keyboard type, validation near the field.
- Actions: one clear primary action per context; destructive actions must be distinguishable.
- Progress: pair colour with text/numeric context; never communicate completion through colour alone.
- Empty states: explain what belongs here and provide the next useful action.
- Loading and errors: preserve layout where possible and show actionable recovery.
- Touch targets: aim for at least 44×44 pt for primary interactive controls.
- Accessibility: meaningful labels, selected/disabled states, sufficient contrast and Dynamic Type support.

## Current implementation status

- Semantic **light and dark** palettes, typography scale, and extended spacing live in `apps/mobile/src/design/tokens.ts`.
- `ThemeProvider` / `useTheme()` follow the system appearance; `StatusBar` adapts with the scheme.
- Shared primitives: `AppText`, `PrimaryButton`, `TextField`, theme-aware `SurfaceCard`, `SectionHeading`, `BottomTabBar` (Ionicons), plus `useHaptics` (respects Reduce Motion).
- Product screens consume themed styles; hardcoded light-only hero hex values are replaced with semantic hero tokens.
- Physical-iPhone design approval (Dynamic Type XXL, VoiceOver pass, haptic feel) remains open. Widget visual parity is a separate track.
