# TuxCMS dashboard design system

TuxCMS is a publishing workbench for website owners and content editors. The interface prioritises finding content, editing it, checking its state, and publishing it with confidence.

This note describes the dashboard as built. The values live in [`tokens.css`](tokens.css) and the component rules in [`dashboard/src/index.css`](dashboard/src/index.css). When this note and those files disagree, the files are right and this note needs updating.

## Direction

- Layout: a workbench, with navigation at the side and the work in the middle
- Navigation: a floating side card on desktop that folds to an icon rail, and slides in over the page on small screens
- Tone: precise, calm, utilitarian
- Theme: black and white, with colour kept for status and for section icons
- Appearance: light, dark, or follow the device
- Signature: the Publish button in the top bar. It shows how many changes are waiting, rests when nothing is, and reports its own result.

## Principles

1. Publishing state is visible before secondary metadata.
2. Controls are direct and terse. Labels describe actions, not aspirations.
3. Surfaces are separated by tone and a faint edge. Shadows are kept for things that float.
4. Icons come from one set at one line weight.
5. The website preview keeps the active frontend theme intact and isolated in its own frame.
6. Content is readable from the first frame. No screen waits on an animation to show its content.

## Typography

- Display and body: the system font on Apple devices (San Francisco), with nothing downloaded. Inter, self-hosted, everywhere else.
- Mono: JetBrains Mono, self-hosted. Used for code and for data such as keys and addresses (`.font-data`), not for labels.
- Sizes: screens use Tailwind's sizes. `text-sm` (14px) is the working size and `text-xs` (12px) the secondary one, with 13px and 15px used in a few controls. Page headings are 24px, weight 600.

## Colour

Every colour is a Tailwind shade, copied exactly and named beside its value in `tokens.css`.

- Greys are pure neutral, with no tint. Light mode is a neutral-100 page with white cards and near-black ink. Dark mode is a black page with neutral-900 cards and near-white ink.
- Actions are black in light mode and white in dark mode.
- Status has four colours, each with a soft fill and a darker ink for labels: green for success and published, rose for danger, amber for warnings, blue for information.
- The focus ring is blue.
- Section icons carry one of ten tones (sky, amber, emerald, pink, teal, orange, violet, lime, red, blue): the 600 shade in light mode and the 400 shade in dark mode.
- Colour is for icons, markers and status labels. Whole surfaces stay neutral.
- Deleting is a red outline and label on the plain surface, never a solid red fill.

## Icons

Hugeicons, Stroke Rounded, drawn at a 1.5 line. Every icon is imported from [`dashboard/src/lib/icons.jsx`](dashboard/src/lib/icons.jsx), which fixes the weight, so a screen cannot change it.

Section and list icons sit on a soft tile of their own colour (`IconTile`): the tile is a 15% wash of the icon's tone with the icon at full strength on top. Icons inside buttons, menus and toolbars stay bare.

## Surfaces

- Card (`.work-surface`): the card colour, a faint edge, a 1.5rem radius, and the smallest lift in light mode. No shadow in dark mode.
- Fields (`.field-control`): a grey well on the card, fully rounded, with no visible border until focused.
- Top bar and floating menus: glass, a see-through fill over a background blur.
- Dialogs and menus: a real drop shadow, because they float over the page.
- Buttons are fully rounded.

## Sizes

- Fields are 40px tall.
- Buttons are 36px by default, 32px small and 44px large. Icon-only buttons in the shadcn set are 32px.
- `.icon-button` and tab triggers are 44px.

## Interaction

- Focus is immediate and visible.
- Hover states are tonal and only applied for fine pointers.
- Pressed buttons move down by 1px. Controls never jump upward.
- Loading keeps labels readable and shows progress inside the control that started it.

## Motion

Motion is plain CSS and short, between 0.2s and 0.42s.

- A screen or dialog rises a few pixels as it arrives. A menu drops in from just above.
- A side sheet slides in from the right.
- A tab's content slides in from the side its tab sits on, following the underline.
- The side card folds and slides on its own transition.
- Skeletons sweep while data loads.

Everything is switched off under `prefers-reduced-motion`.

## Responsive behaviour

- The side card is fixed in place from 64rem (Tailwind's `lg`). Below that it is hidden and slides in over a veil.
- Tables keep their columns and scroll sideways inside their card on narrow screens.

## shadcn variables

The shadcn components read these names. Each one points at a dashboard token, so they follow light and dark with it. The full list is at the end of `dashboard/src/index.css`.

```css
:root {
  --background: var(--color-canvas);
  --foreground: var(--color-ink);
  --card: var(--color-paper);
  --card-foreground: var(--color-ink);
  --primary: var(--color-ink);
  --primary-foreground: var(--color-paper);
  --secondary: var(--color-paper-3);
  --muted: var(--color-paper-2);
  --muted-foreground: var(--color-muted);
  --accent: var(--color-hover);
  --destructive: var(--color-danger);
  --border: var(--color-rule);
  --input: var(--color-rule-2);
  --ring: var(--color-focus);
  --radius: var(--radius-m);
}
```
