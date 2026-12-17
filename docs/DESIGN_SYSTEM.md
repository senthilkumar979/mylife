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

- Initial tokens, reusable surface/navigation components, a Today dashboard, and first visual refreshes for Routine and Quick Capture are implemented.
- Routine and Quick Capture core colour usage has been aligned with semantic tokens; common card and form patterns still need further extraction.
- This is an initial visual direction, not a finished design system.
- Dark appearance, typography scale, spacing/radius tokens adoption, shared components, haptics, motion, VoiceOver audit and physical-device visual QA remain open.
- No screen is considered design-approved until reviewed on an actual iPhone at standard and larger text sizes.
