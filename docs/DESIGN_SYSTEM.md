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

The web companion under `apps/pwa` uses a CRM-inspired workspace layout while keeping MyLife's personal-life modules and their meaning. Native tokens stay unchanged. The visual language is calm, information-dense and operational: neutral surfaces, clear navigation, compact summaries and record lists, with steel blue as the main interaction color.

| Token | Value | Intended use |
|---|---|---|
| Sage | #4E8B61 | Routines, finance, completion |
| Fern | #427D63 | Reminders, budgets, secondary growth |
| Steel | #356A9A | Main actions, navigation, focus |
| Indigo | #3F5682 | Tasks, notes, settings |
| Plum | #72546F | Journal, goals, family |

Surface colors stay neutral; feature colors appear in status labels, progress, and small icon details. Active navigation uses a restrained steel tint. Light surfaces use a cool gray canvas and white panels. Dark mode uses slate surfaces and softened accents.

PWA tokens live in `apps/pwa/src/app/tokens.css`. Use the system sans stack throughout so the interface renders quickly without a font request. Keep headings compact, labels clear, and secondary metadata quiet but readable.

Use a compact spacing scale for tables, filters and record lists. Cards use small radii and subtle borders. Avoid full-bleed gradient heroes, ambient blurred color fields and oversized display type. Dashboard summaries should show useful counts beside the records they describe. Navigation and actions should feel like a practical workbench on desktop and remain touch-friendly on mobile.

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
