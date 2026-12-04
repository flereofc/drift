# Repository guidance

## Project

Drift is a Windows browser built with Tauri, Rust, Svelte, and WebView2. The browser chrome and new-tab experience live in `web/App.svelte`; settings live in `web/Preferences.svelte`; reusable interface icons, selects, and tooltips live in `web/Icon.svelte`, `web/SelectMenu.svelte`, and `web/Tooltips.svelte`.

## UI implementation

- Read `design.md` before changing UI styling or adding visible controls.
- Keep interactive controls keyboard accessible, labeled, and visibly focusable. Preserve native semantics for form inputs and selects.
- Use `Icon.svelte` for new interface icons. Its icons share a 24×24 viewBox, 1.8-unit rounded strokes, and a 20px default size. Mark icons decorative; put accessible names on their controls.
- Use `SelectMenu.svelte` for settings selection controls and the shared tooltip behavior for title text; do not restore platform-styled menu popovers.
- Use the browser CSS tokens for color, spacing, and radii. Do not append competing overrides for the same selector; update the owning rule or the shared finish block.
- Preserve system reduced-motion and forced-colors behavior.
- Do not add a dependency for a small UI treatment or icon.
- Write visible UI labels and headings in sentence case. Never use full uppercase words for labels, section names, buttons, or emphasis.

## Change safety

- Keep edits scoped to the requested work and preserve unrelated repository changes.
- Do not alter browser navigation, persistence formats, or native Rust commands while making visual changes unless the request requires it.
- Report checks that were run and any that were not run.
