# Drift interface design

Drift's interface is quiet, compact browser chrome around a readable page. The chrome should feel like one system: restrained surfaces, legible controls, clear focus, and consistent geometry. Avoid decorative borders around every control; use surface contrast and spacing first, and reserve borders for boundaries that need them.

## Writing

- Write interface labels and headings in sentence case. Never style words or labels in full uppercase; do not use uppercase as visual emphasis.

## Shape and spacing

- Small chips and tightly grouped rows: 6px radius.
- Buttons, inputs, and selects: 8px radius (`--radius-control`). Keep sibling controls on the same radius.
- Cards and grouped content: 12px radius (`--radius-card`).
- Settings modal: 16px outer radius with 8px inset; its inner page card uses 12px. Keep the left navigation on the outer surface.
- Other sheets and overlays: 14px radius (`--radius-panel`). If an overlay docks to a window edge, square only the edge that touches that boundary.
- Circular profile avatars remain circular. Do not mix unrelated radii among controls in one row.
- Give independently interactive controls at least 8px of visual separation. Settings labels and their controls should have clear space; adjacent actions in a row use a 9px gap.

## Color and surfaces

- Use the active browser tokens (`--frame`, `--canvas`, `--panel`, `--control`, `--raised`, `--edge`, `--ink`, `--quiet`, `--accent`) instead of one-off near-duplicate grays. Settings use a near-black modal with a separate, slightly darker content card.
- Prefer a subtle surface change for hover and selected states. Add an outline only where a true boundary or selection needs one.
- Keep keyboard focus visible with the accent color and sufficient contrast. Preserve forced-colors support.
- Prefer quiet grayscale surfaces. Use the graphite accent by default; reserve stronger color for deliberate user choices or an enabled wallpaper palette.

## Icons

- Use the custom `web/Icon.svelte` icon set. Do not mix in emoji or platform-dependent icon fonts.
- Icons use a 24×24 coordinate grid, rounded caps and joins, and a 1.8-unit stroke. The standard size is 20px; compact chrome may use 18–19px. Avoid icons below 16px except for secondary indicators.
- Keep icon optical weight and size consistent among sibling controls. Pair icons with text when an unfamiliar symbol would be ambiguous; icon-only buttons need an accessible label and tooltip.
- Icons are decorative. Accessible names belong on the containing button or input.

## Selects and forms

- Keep native select semantics and keyboard behavior. Use a dark, padded control with a clear chevron and at least 8px of separation between its closed control and its opened picker where the WebView supports a styled picker.
- Picker options need 36px rows, a visible hover/focus state, and an unambiguous selected state. Align the menu to the trigger and portal it outside clipped settings surfaces. Avoid drawing a second border around a select when surface contrast already defines it.
- Keep action buttons separated from selects and file controls; never let their hit targets visually merge.
- Preserve labels, validation feedback, and visible focus states.
- Use the custom `SelectMenu.svelte` for settings pickers so the options sit in a consistent, spaced menu instead of an OS picker that can overlap the control.

## Wallpaper palette

- When the user uploads a custom wallpaper, extract a representative color locally on-device. Offer a switch to tint Drift's accent and surfaces with that color.
- Keep the page text readable and the palette tint subtle. Never send wallpaper pixels to a service.

## Motion

- Use brief, low-distance transitions for hover and selection. Avoid movement that changes layout.
- Respect `prefers-reduced-motion`.
