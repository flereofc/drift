<script lang="ts">
import {tick} from 'svelte';
import {fade} from 'svelte/transition';
import About from './About.svelte';
import Icon from './Icon.svelte';
import SelectMenu from './SelectMenu.svelte';
import {searchEngines} from './searchEngines';
export let section='Appearance';
export let layout:'side'|'top'='side';
export let background='wallpaper';
export let wallpaper='';
export let wallpaperBlur=0;
export let wallpaperAccent='hsl(220 4% 68%)';
export let imageColors=false;
export let profileName='';
export let avatar='';
export let banner='';
export let engine='google';
export let density='comfortable';
export let toolbar='standard';
export let accent='ice';
export let importPins:()=>void;
export let dismiss:()=>void;
export let updateImage:(event:Event,kind:'wallpaper'|'avatar'|'banner'|'shortcut')=>void;
export let pinCount=0;
const sections=[{name:'Appearance',icon:'appearance'},{name:'Shortcuts',icon:'grid'},{name:'Search',icon:'search'},{name:'Profile',icon:'profile'},{name:'About',icon:'info'}];
const sectionDescriptions:Record<string,string>={Appearance:'Change the look and feel of Drift.',Shortcuts:'Manage the sites saved on your new-tab page.',Search:'Choose how Drift searches the web.',Profile:'Personalize your browser profile.',About:'Drift version and update information.'};
const settingSearch=[
  {label:'Background',section:'Appearance',id:'setting-background',keywords:'wallpaper image photo plain custom blur'},
  {label:'Tabs',section:'Appearance',id:'setting-tabs',keywords:'side top layout'},
  {label:'Toolbar',section:'Appearance',id:'setting-toolbar',keywords:'minimal standard'},
  {label:'Toolbar spacing',section:'Appearance',id:'setting-density',keywords:'compact comfortable density'},
  {label:'Accent',section:'Appearance',id:'setting-accent',keywords:'graphite sage sand color'},
  {label:'Wallpaper colors',section:'Appearance',id:'setting-wallpaper-colors',keywords:'custom image palette tint'},
  {label:'Default search engine',section:'Search',id:'setting-engine',keywords:'google duckduckgo bing brave ecosia yahoo startpage kagi'},
  {label:'Saved sites',section:'Shortcuts',id:'setting-shortcuts',keywords:'pins shortcut bookmarks import'},
  {label:'Display name',section:'Profile',id:'setting-profile',keywords:'avatar picture banner'},
];
let navQuery='';
$: matchingSettings=settingSearch.filter(item=>(item.label+' '+item.keywords).toLowerCase().includes(navQuery.trim().toLowerCase()));
async function openSetting(item:{section:string;id:string}){section=item.section;await tick();document.getElementById(item.id)?.scrollIntoView({block:'center',behavior:'smooth'});}
const variations=[{key:'wallpaper',title:'Default wallpaper',hint:'Courtyard photo'},{key:'custom',title:'Custom image',hint:'Choose a photo from your computer.'},{key:'plain',title:'Plain',hint:'Solid dark background'}];
const layoutOptions=[{label:'Side',value:'side',glyph:'layout-side'},{label:'Top',value:'top',glyph:'layout-top'}];
const toolbarOptions=[{label:'Standard',value:'standard',glyph:'toolbar-standard'},{label:'Minimal',value:'minimal',glyph:'toolbar-minimal'}];
const densityOptions=[{label:'Comfortable',value:'comfortable',glyph:'spacing-comfortable'},{label:'Compact',value:'compact',glyph:'spacing-compact'}];
const accentOptions=[{label:'Graphite',value:'graphite',swatch:'#b1b3b7'},{label:'Sage',value:'sage',swatch:'#9aaf92'},{label:'Sand',value:'sand',swatch:'#c3a77e'}];
</script>
<section class="preferences" aria-label="Drift settings">
  <nav aria-label="Settings sections" class="pref-nav">
      <button class="pref-back" on:click={dismiss} aria-label="Close settings"><Icon name="back" size={19}/><span>Back</span></button>
      <label class="pref-search"><Icon name="search" size={15}/><input aria-label="Find settings" placeholder="Find settings" bind:value={navQuery}/></label>
    {#if !navQuery.trim()}
      {#each sections as item}
        <button class:selected={section===item.name} aria-label={item.name} aria-current={section===item.name?'page':undefined} on:click={()=>section=item.name}>
          <Icon name={item.icon} size={16}/><span>{item.name}</span>
        </button>
      {/each}
    {:else if matchingSettings.length}
      {#each matchingSettings as item}
        <button class="setting-result" aria-label={item.label+', '+item.section} on:click={()=>openSetting(item)}>
          <Icon name={item.section==='Search'?'search':item.section==='Shortcuts'?'grid':item.section==='Profile'?'profile':'settings'} size={15}/><span>{item.label}<small>{item.section}</small></span>
        </button>
      {/each}
    {:else}<p class="no-results">No settings found</p>{/if}
  </nav>
  <div class="pref-body">
    {#if section!=='About'}<header><h1>{section}</h1><p>{sectionDescriptions[section]}</p></header>{/if}
    {#if section==='Appearance'}
      <h2 id="setting-background">Background</h2>
      <div class="pref-group" transition:fade={{duration:150}}>
        {#each variations as v}
          <button class="option" on:click={()=>background=v.key} aria-pressed={background===v.key}>
            <span class={'sample '+v.key}>{#if v.key==='custom'&&wallpaper}<img src={wallpaper} alt="" />{/if}</span>
            <span class="option-text"><strong>{v.title}</strong><span>{v.hint}</span></span>
            <span class:checked={background===v.key} class="radio" aria-hidden="true"></span>
          </button>
        {/each}
        {#if background==='custom'}<label class="file-button" transition:fade={{duration:140}}>Choose background<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" on:change={(e)=>updateImage(e,'wallpaper')} /></label>{/if}
        {#if background==='custom'}<label class="blur-control" for="wallpaper-blur" transition:fade={{duration:140}}><span><strong>Background blur</strong><output for="wallpaper-blur">{wallpaperBlur}px</output></span><input id="wallpaper-blur" type="range" min="0" max="20" step="1" bind:value={wallpaperBlur} style:--blur-progress={`${wallpaperBlur/20*100}%`} disabled={!wallpaper} aria-label="Background blur" /></label>{/if}
      </div>
      <h2>Layout</h2>
      <div class="pref-group">
        <div class="setting-line" id="setting-tabs"><span class="setting-label"><Icon name="tabs" size={16}/><span>Tabs</span></span><SelectMenu label="Tabs" bind:value={layout} options={layoutOptions}/></div>
        <div class="setting-line" id="setting-toolbar"><span class="setting-label"><Icon name="toolbar" size={16}/><span>Toolbar</span></span><SelectMenu label="Toolbar" bind:value={toolbar} options={toolbarOptions}/></div>
        <div class="setting-line" id="setting-density"><span class="setting-label"><Icon name="spacing" size={16}/><span>Toolbar spacing</span></span><SelectMenu label="Toolbar spacing" bind:value={density} options={densityOptions}/></div>
        <div class="setting-line" id="setting-accent"><span class="setting-label"><Icon name="palette" size={16}/><span>Accent</span></span><SelectMenu label="Accent" bind:value={accent} options={accentOptions}/></div>
        <div class="setting-line palette-row" id="setting-wallpaper-colors"><span class="setting-label"><Icon name="image" size={16}/><span><strong>Wallpaper colors</strong><small>{background==='custom'&&wallpaper?'Tint Drift to match your image.':'Choose a custom image to use its colors.'}</small></span></span><span class="palette-swatch" style:background={wallpaperAccent} aria-hidden="true"></span><button class="palette-toggle" role="switch" aria-label="Use wallpaper color palette" aria-checked={imageColors} disabled={background!=='custom'||!wallpaper} on:click={()=>imageColors=!imageColors}><span class="switch-thumb" aria-hidden="true"></span></button></div>
      </div>
    {:else if section==='Shortcuts'}
      <div class="pref-group" transition:fade={{duration:150}}>
        <div class="setting-line" id="setting-shortcuts"><span><strong>Saved sites</strong><small>{pinCount} {pinCount===1?'shortcut':'shortcuts'} on your new-tab page</small></span></div>
        <div class="setting-line"><span><strong>Import bookmarks</strong><small>Choose an HTML export from another browser.</small></span><button class="secondary" on:click={importPins}>Import</button></div>
      </div>
    {:else if section==='About'}
      <About />
    {:else if section==='Search'}
      <div class="pref-group" transition:fade={{duration:150}}><div class="setting-line" id="setting-engine"><span><strong>Default search engine</strong><small>Used in the address bar and on new tabs.</small></span><SelectMenu label="Default search engine" bind:value={engine} options={searchEngines}/></div></div>
    {:else}
      <div class="profile-card" transition:fade={{duration:150}}>
        <div class="banner">{#if banner}<img src={banner} alt="Profile banner"/>{/if}</div>
        <div class="profile-id"><div class="avatar">{#if avatar}<img src={avatar} alt=""/>{:else}{(profileName.trim().slice(0,1)||'D').toUpperCase()}{/if}</div><strong>{profileName.trim()||'Drift profile'}</strong></div>
      </div>
      <div class="pref-group profile-fields" id="setting-profile" transition:fade={{duration:150}}>
        <label class="setting-line"><span>Display name</span><input type="text" maxlength="40" placeholder="Drift profile" bind:value={profileName}/></label>
        <div class="setting-line"><span>Profile picture</span><div class="image-actions">{#if avatar}<button class="secondary" transition:fade={{duration:130}} on:click={()=>avatar=''}>Reset</button>{/if}<label class="file-button">Choose image<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Choose profile picture" on:change={(e)=>updateImage(e,'avatar')} /></label></div></div>
        <div class="setting-line"><span>Profile banner</span><div class="image-actions">{#if banner}<button class="secondary" transition:fade={{duration:130}} on:click={()=>banner=''}>Reset</button>{/if}<label class="file-button">Choose image<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Choose profile banner" on:change={(e)=>updateImage(e,'banner')} /></label></div></div>
      </div>
    {/if}
  </div>
</section>
<style>
/* Structure only. Visual values live in the finish block at the end of this file. */
.preferences{
  --settings-ink:var(--ink,#edeeef);--settings-muted:var(--quiet,#a5a7aa);
  --settings-surface:var(--canvas,#191a1c);--settings-side:var(--panel,#222427);
  --settings-hover:var(--hover,#292c30);--settings-selected:var(--raised,#34373b);
  --settings-focus:var(--accent,#b1b3b7);
  min-height:100%;display:grid;color:var(--settings-ink);color-scheme:dark
}
.pref-nav{display:flex;align-items:stretch;flex-direction:column;gap:2px}
.pref-nav button{display:flex;align-items:center;gap:9px;text-align:left;border:0;background:transparent;color:var(--settings-muted);transition:background-color 120ms ease-out,color 120ms ease-out}
.pref-nav button:hover{background:var(--settings-hover);color:var(--settings-ink)}
.option:hover .sample{filter:brightness(1.08)}
.pref-nav button.selected{background:var(--settings-selected);color:var(--settings-ink);font-weight:600}
.pref-body{min-width:0}
h1{font-family:'Segoe UI Variable Display','Segoe UI',sans-serif}
h2{color:var(--settings-ink)}
.pref-group{display:flex;flex-direction:column}
.option{display:grid;align-items:center;text-align:left;width:100%;grid-template-columns:76px minmax(0,1fr) 16px;gap:12px;border:0;background:transparent;transition:background-color 120ms ease-out}
.option-text{display:grid;gap:3px}
.option-text strong,.setting-line strong{color:var(--settings-ink)}
.option-text>span,.setting-line small{display:block;line-height:1.4}
.sample{display:block;overflow:hidden;border:0}
.sample.wallpaper{background:#22353f url('./courtyard.png') center/cover}
.sample.custom{background:var(--raised,#35383d)}
.sample.plain{background:var(--card,#121315)}
.sample img,.banner img,.avatar img{width:100%;height:100%;object-fit:cover;display:block}
.radio{display:grid;place-items:center;width:15px;height:15px;border:1px solid #737981;border-radius:50%}
.radio.checked{border-color:var(--settings-focus)}
.radio.checked::after{content:'';width:7px;height:7px;border-radius:50%;background:var(--settings-focus)}
.setting-line{display:flex;align-items:center;justify-content:space-between;color:var(--settings-ink)}
.setting-line>span:first-child{min-width:0;flex:1}
.setting-line small{margin-top:3px}
.setting-line input:not([type=file]){max-width:48%;min-width:130px}
.file-button,.secondary{position:relative;display:inline-flex;align-items:center;cursor:pointer;white-space:nowrap;transition:background-color 120ms ease-out}
.blur-control{display:grid;gap:8px;padding:8px 0 2px;color:var(--settings-ink)}
.blur-control>span{display:flex;align-items:center;justify-content:space-between;gap:12px}
.blur-control output{color:var(--settings-muted);font-variant-numeric:tabular-nums}
.blur-control input{appearance:none;-webkit-appearance:none;width:100%;height:20px;margin:0;padding:0;border:0;border-radius:0;background:transparent;cursor:pointer}
.blur-control input::-webkit-slider-runnable-track{height:4px;border-radius:4px;background:linear-gradient(to right,var(--settings-focus) 0%,var(--settings-focus) var(--blur-progress),var(--settings-control-hover) var(--blur-progress),var(--settings-control-hover) 100%)}
.blur-control input::-moz-range-track{height:4px;border-radius:4px;background:var(--settings-control-hover)}
.blur-control input::-moz-range-progress{height:4px;border-radius:4px;background:var(--settings-focus)}
.blur-control input::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;margin-top:-5px;border:2px solid var(--settings-focus);border-radius:50%;background:var(--settings-card);box-shadow:0 1px 4px rgb(0 0 0/.35);transition:transform 120ms ease-out,background-color 120ms ease-out}
.blur-control input::-moz-range-thumb{width:10px;height:10px;border:2px solid var(--settings-focus);border-radius:50%;background:var(--settings-card);box-shadow:0 1px 4px rgb(0 0 0/.35);transition:transform 120ms ease-out,background-color 120ms ease-out}
.blur-control input:focus-visible{outline:none}
.blur-control input:focus-visible::-webkit-slider-thumb{background:var(--settings-focus);transform:scale(1.12)}
.blur-control input:focus-visible::-moz-range-thumb{background:var(--settings-focus);transform:scale(1.12)}
.blur-control input:disabled{cursor:not-allowed;opacity:.5}
.file-button input{position:absolute;opacity:0;inset:0;width:100%;cursor:pointer}
.preferences :is(button,input):focus-visible,.file-button:focus-within{outline:2px solid var(--settings-focus);outline-offset:2px}
.option:focus-visible{outline-offset:-3px}
.profile-card{overflow:hidden;margin-bottom:16px}
.banner{height:74px;background:var(--control,#2b2d31)}
.profile-id{display:flex;gap:9px;align-items:center;padding:0 12px 10px;margin-top:-16px}
.profile-id strong{margin-top:16px;font-weight:600;font-size:13px}
.avatar{display:grid;place-items:center;position:relative;width:42px;height:42px;flex:none;background:var(--raised,#34363a);color:var(--settings-ink);border:3px solid var(--card,#141414);border-radius:50%;overflow:hidden;font-size:16px}
.image-actions{display:flex;flex:none}
@media(max-width:580px){.option{grid-template-columns:46px minmax(0,1fr) 16px}.image-actions{flex-wrap:wrap;justify-content:flex-end}}
@media(prefers-reduced-motion:reduce){.pref-nav button,.option,.file-button,.secondary{transition:none}}

/* Settings: plain navigation beside one quiet content card, on the shared control scale. */
.preferences{
 --settings-control-height:34px;--settings-radius-control:8px;--settings-radius-card:12px;
 --settings-row-block:12px;--settings-card:var(--card,#0c0c0c);--settings-card-soft:rgb(255 255 255/.035);
 --settings-line:rgb(255 255 255/.06);--settings-control:rgb(255 255 255/.06);--settings-control-hover:rgb(255 255 255/.1);
 grid-template-columns:232px minmax(0,1fr);gap:4px;padding:4px;background:transparent
}
.pref-nav{min-width:0;padding:6px 0;background:transparent;border:0}
.pref-nav .pref-back{min-height:var(--settings-control-height);margin:0 0 8px;padding:0 10px}
.pref-nav button{min-height:var(--settings-control-height);border-radius:var(--settings-radius-control);padding-inline:10px;font-size:14px}
.pref-nav button :global(.drift-icon){width:16px;height:16px}
.pref-search{height:var(--settings-control-height);flex:none;display:flex;align-items:center;gap:8px;margin:0 0 8px;padding:0 10px;border-radius:var(--settings-radius-control);background:var(--settings-control);color:var(--settings-muted)}
.pref-search input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:var(--settings-ink);font:inherit;font-size:13px}
.pref-search input::placeholder{color:var(--settings-muted)}
.pref-nav .setting-result{height:auto;min-height:42px;align-items:flex-start;gap:8px;padding:7px 10px;text-align:left}
.pref-nav .setting-result :global(.drift-icon){margin-top:2px;color:var(--settings-muted)}
.pref-nav .setting-result span{min-width:0;display:grid;gap:2px}
.pref-nav .setting-result small{color:var(--settings-muted);font-size:11px}
.no-results{margin:12px 10px;color:var(--settings-muted);font-size:12px;line-height:1.4}
.pref-body{width:100%;height:100%;min-width:0;min-height:0;overflow:auto;margin:0;padding:22px 28px 30px;border-radius:var(--settings-radius-card);background:var(--settings-card);scrollbar-width:none}
.pref-body::-webkit-scrollbar{display:none}
.pref-body header{display:flex;flex-direction:column;gap:4px;margin:0 0 10px}
.pref-body h1{font-size:17px;font-weight:600;letter-spacing:0}
.pref-body header p{margin:0;color:var(--settings-muted);font-size:13px;line-height:1.4}
.pref-body h2{margin:18px 0 4px;font-size:14px;font-weight:500}
.pref-group{border:0}
.option{padding:var(--settings-row-block) 0;border-radius:var(--settings-radius-control)}
.option+.option,.setting-line+.setting-line{border-top:1px solid var(--settings-line)}
.sample{height:42px;border-radius:var(--settings-radius-control);background:var(--settings-control);transition:filter 120ms ease-out}
.setting-line{min-height:0;gap:24px;padding:var(--settings-row-block) 0;font-size:14px}
.setting-label{display:flex;align-items:flex-start;gap:10px}
.setting-label :global(.drift-icon){margin-top:2px;color:var(--settings-muted)}
.setting-line strong{font-size:14px;font-weight:500}
.setting-line small{font-size:12.5px;color:var(--settings-muted)}
.setting-line input:not([type=file]),.file-button,.secondary{height:var(--settings-control-height);margin:0;padding:0 12px;border:0;border-radius:var(--settings-radius-control);background:var(--settings-control);color:var(--settings-ink);font:inherit;font-size:13px}
.setting-line input:not([type=file]):focus,.file-button:hover,.secondary:hover{background:var(--settings-control-hover)}
.pref-group>.file-button{align-self:flex-start;margin:var(--settings-row-block) 0}
.image-actions{gap:8px}
.profile-card{border-radius:var(--settings-radius-card);background:var(--settings-card-soft)}
.palette-toggle{appearance:none;box-sizing:border-box;display:flex;align-items:center;width:40px;height:22px;min-width:40px;flex:none;padding:3px;border:0;border-radius:11px;background:var(--settings-control-hover);cursor:pointer;transition:background-color 140ms ease-out}
.palette-toggle[aria-checked=true]{background:var(--settings-focus)}
.palette-toggle:disabled{background:var(--settings-control);cursor:not-allowed}
.switch-thumb{display:block;width:16px;height:16px;flex:none;border-radius:50%;background:#aeb0b2;transition:transform 140ms ease-out,background-color 140ms ease-out}
.palette-toggle[aria-checked=true] .switch-thumb{background:#171819;transform:translateX(18px)}
.palette-toggle:disabled .switch-thumb{background:#77797b}
@media(max-width:740px){.preferences{grid-template-columns:188px minmax(0,1fr)}.pref-body{padding-inline:20px}}
@media(max-width:580px){.preferences{grid-template-columns:52px minmax(0,1fr)}.pref-nav .pref-back{padding-inline:0;justify-content:center}.pref-nav .pref-back span{display:none}.pref-search{padding-inline:6px}.pref-search input{display:none}.pref-nav button{padding-inline:0;justify-content:center}.pref-nav button span{display:none}.pref-body{padding:18px 14px}.setting-line{gap:12px}.setting-line>span:first-child{min-width:90px}}
@media(prefers-reduced-motion:reduce){.pref-nav button,.option,.sample,.file-button,.secondary,.palette-toggle,.switch-thumb{transition:none}}
@media(forced-colors:active){.blur-control input::-webkit-slider-runnable-track,.blur-control input::-moz-range-track{background:CanvasText}.blur-control input::-moz-range-progress{background:Highlight}.blur-control input::-webkit-slider-thumb,.blur-control input::-moz-range-thumb{border-color:CanvasText;background:Canvas;box-shadow:none}.blur-control input:focus-visible::-webkit-slider-thumb,.blur-control input:focus-visible::-moz-range-thumb{background:Highlight}}

</style>
