<script lang="ts">
  import {onDestroy,tick} from 'svelte';
  import Icon from './Icon.svelte';
  import type {IconName} from './Icon.svelte';

  type Choice={label:string;value:string;icon?:string;glyph?:string;swatch?:string};
  export let label='Select';
  export let value='';
  export let options:Choice[]=[];

  let root:HTMLElement, trigger:HTMLButtonElement, listbox:HTMLDivElement;
  let open=false, activeIndex=0, top:number|undefined=0, bottom:number|undefined, right=0, maxHeight=400, selectedIndex=0, selected='', menuId='';
  $: selectedIndex=Math.max(0,options.findIndex(option=>option.value===value));
  $: selected=options[selectedIndex]?.label??value;
  $: selectedOption=options[selectedIndex];
  $: menuId='drift-select-'+label.toLowerCase().replace(/[^a-z0-9]+/g,'-');

  function portal(node:HTMLElement){
    document.body.appendChild(node);
    return {destroy(){node.remove();}};
  }
  async function show(index=selectedIndex){
    const rect=trigger.getBoundingClientRect();
    const spaceBelow=innerHeight-rect.bottom-16, spaceAbove=rect.top-16;
    const up=spaceBelow<180&&spaceAbove>spaceBelow;
    right=Math.max(8,Math.min(innerWidth-rect.right,innerWidth-248));
    top=up?undefined:rect.bottom+6;
    bottom=up?innerHeight-rect.top+6:undefined;
    maxHeight=Math.max(120,up?spaceAbove-6:spaceBelow-6);
    activeIndex=Math.max(0,Math.min(options.length-1,index));
    open=true;
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('keydown',globalKey,true);
    window.addEventListener('resize',close);
    window.addEventListener('scroll',scrolled,true);
    await tick();
    listbox?.querySelector<HTMLButtonElement>(`[data-index="${activeIndex}"]`)?.focus();
  }
  function close(){
    open=false;
    document.removeEventListener('pointerdown',outside,true);
    document.removeEventListener('keydown',globalKey,true);
    window.removeEventListener('resize',close);
    window.removeEventListener('scroll',scrolled,true);
  }
  function toggle(){if(open)close();else void show();}
  function choose(option:Choice){value=option.value;close();void tick().then(()=>trigger?.focus());}
  function onTriggerKeydown(event:KeyboardEvent){
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault();void show(event.key==='ArrowDown'?selectedIndex:Math.max(0,selectedIndex-1));
    }
  }
  function onOptionKeydown(event:KeyboardEvent,index:number){
    if(event.key==='Escape'){event.preventDefault();close();trigger?.focus();return;}
    let next=index;
    if(event.key==='ArrowDown')next=(index+1)%options.length;
    else if(event.key==='ArrowUp')next=(index-1+options.length)%options.length;
    else if(event.key==='Home')next=0;
    else if(event.key==='End')next=options.length-1;
    else return;
    event.preventDefault();activeIndex=next;
    void tick().then(()=>listbox?.querySelector<HTMLButtonElement>(`[data-index="${next}"]`)?.focus());
  }
  function outside(event:PointerEvent){if(open&&!root?.contains(event.target as Node)&&!listbox?.contains(event.target as Node))close();}
  function globalKey(event:KeyboardEvent){if(event.key==='Escape'){event.stopImmediatePropagation();event.preventDefault();close();trigger?.focus();}}
  function scrolled(event:Event){const target=event.target as Node;if(!listbox?.contains(target))close();}
  onDestroy(close);
</script>

<div class="select-menu" bind:this={root}>
  <button class="select-trigger" bind:this={trigger} type="button" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={menuId} on:click={toggle} on:keydown={onTriggerKeydown}>
    <span class="trigger-value">{#if selectedOption?.icon}<img class="choice-icon" src={selectedOption.icon} alt="" />{:else if selectedOption?.glyph}<Icon name={selectedOption.glyph as IconName} size={16}/>{:else if selectedOption?.swatch}<span class="choice-swatch" style:background={selectedOption.swatch} aria-hidden="true"></span>{/if}<span>{selected}</span></span><Icon name="chevron-down" size={17}/>
  </button>
  {#if open}
    <div class="select-popover" bind:this={listbox} use:portal id={menuId} role="listbox" aria-label={label} style:top={top===undefined?undefined:top+'px'} style:bottom={bottom===undefined?undefined:bottom+'px'} style:right={right+'px'} style:max-height={maxHeight+'px'}>
      {#each options as option,index (option.value)}
        <button class="select-option" class:selected={option.value===value} type="button" role="option" aria-selected={option.value===value} tabindex={index===activeIndex?0:-1} data-index={index} on:focus={()=>activeIndex=index} on:keydown={(event)=>onOptionKeydown(event,index)} on:click={()=>choose(option)}>
          <span class="option-value">{#if option.icon}<img class="choice-icon" src={option.icon} alt="" />{:else if option.glyph}<Icon name={option.glyph as IconName} size={16}/>{:else if option.swatch}<span class="choice-swatch" style:background={option.swatch} aria-hidden="true"></span>{/if}<span>{option.label}</span></span>{#if option.value===value}<Icon name="check" size={17}/>{/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .select-menu{width:min(48%,220px);min-width:min(138px,48%);flex:none}
  .select-trigger{width:100%;height:var(--control-height,34px);display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 10px 0 12px;border:0;border-radius:var(--radius-control,8px);background:rgb(255 255 255/.06);color:var(--ink,#eff0f2);font:inherit;font-size:13px;text-align:left;cursor:pointer;transition:background-color 130ms ease-out}
  .select-trigger:hover,.select-trigger[aria-expanded=true]{background:rgb(255 255 255/.1)}
  .select-trigger :global(.drift-icon){color:rgb(255 255 255/.6)}
  .trigger-value,.option-value{min-width:0;display:inline-flex;align-items:center;gap:9px}
  .choice-icon{width:16px;height:16px;flex:none;object-fit:contain;border-radius:4px}
  .choice-swatch{width:14px;height:14px;flex:none;border-radius:50%;box-shadow:inset 0 0 0 1px rgb(255 255 255/.2)}
  .option-value :global(.drift-icon){color:rgb(255 255 255/.6)}
  .select-option.selected .option-value :global(.drift-icon){color:#fff}
  .select-trigger:focus-visible{outline:2px solid var(--accent,#b0b3b8);outline-offset:2px}
  .select-popover{position:fixed;z-index:70;min-width:min(240px,calc(100vw - 16px));max-width:calc(100vw - 16px);display:flex;flex-direction:column;gap:2px;overflow:auto;padding:4px;border:0;border-radius:var(--radius-card,12px);background:var(--menu,#1f1f1f);box-shadow:0 12px 30px rgb(0 0 0/.35);opacity:1}
  .select-option{flex:none;min-height:36px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 10px;border:0;border-radius:var(--radius-control,8px);background:transparent;color:rgb(255 255 255/.7);font:inherit;font-size:13px;text-align:left;cursor:pointer;transition:background-color 120ms,color 120ms}
  .select-option:hover,.select-option:focus-visible{outline:none;background:rgb(255 255 255/.05);color:#fff}
  .select-option.selected{background:rgb(255 255 255/.08);color:#fff}
  .select-option :global(.drift-icon){color:#fff}
  @media(max-width:520px){.select-menu{width:48%;min-width:min(122px,48%)}.select-trigger{padding-inline:9px}}
  @media(prefers-reduced-motion:reduce){.select-trigger,.select-popover{transition:none}}
  @media(forced-colors:active){.select-trigger:focus-visible,.select-option:focus-visible{outline:2px solid Highlight}}
</style>
