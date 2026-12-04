<script lang="ts">
  import {onDestroy,onMount} from 'svelte';

  const tooltipId='drift-custom-tooltip';
  let text='',left=0,top=0,timer:ReturnType<typeof setTimeout>|undefined;
  let target:HTMLElement|null=null;

  function source(node:EventTarget|null){
    if(!(node instanceof Element))return null;
    const titled=node.closest<HTMLElement>('[title],[data-custom-tooltip]');
    if(titled)return titled;
    const labelled=node.closest<HTMLElement>('button[aria-label],[role="button"][aria-label]');
    return labelled&&!labelled.textContent?.trim()?labelled:null;
  }
  function hide(){
    if(timer)clearTimeout(timer);
    timer=undefined;text='';
    if(target){
      const current=(target.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean).filter(id=>id!==tooltipId);
      if(current.length)target.setAttribute('aria-describedby',current.join(' '));
      else target.removeAttribute('aria-describedby');
    }
    target=null;
  }
  function show(node:HTMLElement,delay:number){
    const value=node.dataset.customTooltip||node.getAttribute('title')||node.getAttribute('aria-label')||'';
    if(!value)return;
    if(target===node&&text)return;
    hide();
    node.dataset.customTooltip=value;
    node.removeAttribute('title');
    const descriptions=(node.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean);
    if(!descriptions.includes(tooltipId))node.setAttribute('aria-describedby',[...descriptions,tooltipId].join(' '));
    target=node;
    timer=setTimeout(()=>{
      if(!target?.isConnected)return hide();
      const rect=target.getBoundingClientRect();
      const width=Math.min(280,Math.max(92,value.length*7+24));
      left=Math.max(8,Math.min(window.innerWidth-width-8,rect.left+rect.width/2-width/2));
      top=rect.top>=44?rect.top-38:rect.bottom+8;
      text=value;
    },delay);
  }
  function pointerOver(event:PointerEvent){const node=source(event.target);if(node)show(node,420);}
  function pointerOut(event:PointerEvent){
    if(!target)return;
    const next=event.relatedTarget;
    if(next instanceof Node&&target.contains(next))return;
    const from=source(event.target);
    if(from===target)hide();
  }
  function focusIn(event:FocusEvent){const node=source(event.target);if(node)show(node,220);}
  function focusOut(event:FocusEvent){
    const from=source(event.target),next=event.relatedTarget;
    if(from===target&&(!(next instanceof Node)||!target.contains(next)))hide();
  }
  onMount(()=>{
    document.addEventListener('pointerover',pointerOver);
    document.addEventListener('pointerout',pointerOut);
    document.addEventListener('focusin',focusIn);
    document.addEventListener('focusout',focusOut);
  });
  onDestroy(()=>{
    hide();
    document.removeEventListener('pointerover',pointerOver);
    document.removeEventListener('pointerout',pointerOut);
    document.removeEventListener('focusin',focusIn);
    document.removeEventListener('focusout',focusOut);
  });
</script>

{#if text}<div class="custom-tooltip" id={tooltipId} role="tooltip" style:left={left+'px'} style:top={top+'px'}>{text}</div>{/if}

<style>
  .custom-tooltip{position:fixed;z-index:100;max-width:min(280px,calc(100vw - 24px));padding:7px 10px;border:0;border-radius:7px;background:var(--tooltip,#38393c);color:#f0f1f2;box-shadow:0 6px 18px rgb(0 0 0/.3);font:500 12px/1.35 'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif;text-align:center;pointer-events:none;animation:tooltip-in 100ms ease-out both}
  @keyframes tooltip-in{from{opacity:0;transform:translateY(2px)}to{opacity:1;transform:translateY(0)}}
  @media(prefers-reduced-motion:reduce){.custom-tooltip{animation:none}}
  @media(forced-colors:active){.custom-tooltip{border:1px solid CanvasText;background:Canvas;color:CanvasText}}
</style>
