<script module lang="ts">
  export type IconName = 'appearance'|'grid'|'search'|'info'|'profile'|'back'|'close'|'plus'|'arrow-right'|'chevron-down'|'pin'|'globe'|'image'|'download'|'settings'|'sleep'|'split'|'copy'|'qr'|'file'|'moon'|'refresh'|'check'|'tabs'|'toolbar'|'spacing'|'palette'|'layout-side'|'layout-top'|'toolbar-standard'|'toolbar-minimal'|'spacing-comfortable'|'spacing-compact';
</script>
<script lang="ts">
  export let name: IconName = 'info';
  export let size = 20;
</script>
<svg class="drift-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {#if name==='appearance'}<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="m4 15 5-5 4 4 3-2 4 4"/>
  {:else if name==='grid'}<rect x="4" y="4" width="7" height="7" rx="1.7"/><rect x="13" y="4" width="7" height="7" rx="1.7"/><rect x="4" y="13" width="7" height="7" rx="1.7"/><rect x="13" y="13" width="7" height="7" rx="1.7"/>
  {:else if name==='search'}<circle cx="10.5" cy="10.5" r="6.25"/><path d="m15.2 15.2 4.3 4.3"/>
  {:else if name==='info'}<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>
  {:else if name==='profile'}<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/>
  {:else if name==='back'}<path d="m14.5 5-7 7 7 7"/>
  {:else if name==='close'}<path d="m6 6 12 12M18 6 6 18"/>
  {:else if name==='plus'}<path d="M12 5v14M5 12h14"/>
  {:else if name==='arrow-right'}<path d="M5 12h14m-6-6 6 6-6 6"/>
  {:else if name==='chevron-down'}<path d="m6 9 6 6 6-6"/>
  {:else if name==='pin'}<path d="m12 3 2.7 5.4 6 .9-4.3 4.2 1 6-5.4-2.9-5.4 2.9 1-6-4.3-4.2 6-.9z"/>
  {:else if name==='globe'}<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>
  {:else if name==='image'}<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/>
  {:else if name==='download'}<path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3"/>
  {:else if name==='settings'}<circle cx="12" cy="12" r="3.5"/><path d="M19.4 15a2 2 0 0 0 0-6l1-1.6-2-2-1.8 1a2 2 0 0 0-5.2 0l-1.8-1-2 2 1 1.8a2 2 0 0 0 0 5.2l-1 1.8 2 2 1.8-1a2 2 0 0 0 5.2 0l1.8 1 2-2z"/>
  {:else if name==='sleep'||name==='moon'}<path d="M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z"/>
  {:else if name==='split'}<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M12 5v14"/>
  {:else if name==='copy'}<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>
  {:else if name==='qr'}<path d="M4 9V4h5m6 0h5v5M4 15v5h5m11-5v5h-5"/><rect x="8" y="8" width="3" height="3" rx=".5"/><path d="M15 8h1v3m-8 4h3v1m4-2v2h1"/>
  {:else if name==='file'}<path d="M6 3.5h8l4 4V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z"/><path d="M14 4v4h4"/>
  {:else if name==='refresh'}<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9a7 7 0 0 1 11.8-2L20 12M4 12l2.7 5a7 7 0 0 0 11.8-2"/>
  {:else if name==='check'}<path d="m5 12 4 4L19 6"/>
  {:else if name==='tabs'}<path d="M3.5 9.5V6.3a1.8 1.8 0 0 1 1.8-1.8h4l2 2.5h7.4a1.8 1.8 0 0 1 1.8 1.8V17a1.8 1.8 0 0 1-1.8 1.8H5.3A1.8 1.8 0 0 1 3.5 17z"/><path d="M3.5 10.5h17"/>
  {:else if name==='toolbar'}<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M6.5 7h2"/>
  {:else if name==='spacing'}<path d="M4 6h16M4 18h16M12 9.5v5m-2-2 2 2 2-2m-4-5 2-2 2 2"/>
  {:else if name==='palette'}<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.9-.8 1.9-1.8 0-1-.8-1.6-.8-2.4 0-.9.7-1.6 1.6-1.6h1.5c2.1 0 3.8-1.7 3.8-3.8A8.5 8.5 0 0 0 12 3.5Z"/><circle cx="7.6" cy="11.5" r=".9"/><circle cx="9.6" cy="7.9" r=".9"/><circle cx="14" cy="7.5" r=".9"/>
  {:else if name==='layout-side'}<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 5v14"/>
  {:else if name==='layout-top'}<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17"/>
  {:else if name==='toolbar-standard'}<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M6.5 7.2h.01M9.5 7.2h.01M12.5 7.2h.01"/>
  {:else if name==='toolbar-minimal'}<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M6.5 7.2h.01"/>
  {:else if name==='spacing-comfortable'}<rect x="4" y="4" width="16" height="4.5" rx="1.5"/><rect x="4" y="15.5" width="16" height="4.5" rx="1.5"/>
  {:else if name==='spacing-compact'}<rect x="4" y="7.5" width="16" height="4.5" rx="1.5"/><rect x="4" y="12" width="16" height="4.5" rx="1.5"/>
  {/if}
</svg>
<style>.drift-icon{display:block;flex:none;stroke-width:1.8}</style>
