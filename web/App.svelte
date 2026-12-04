<script lang="ts">
import {onMount,tick} from 'svelte';
import {fade,fly,scale} from 'svelte/transition';
import {invoke} from '@tauri-apps/api/core';
import {listen,type UnlistenFn} from '@tauri-apps/api/event';
import {getCurrentWindow} from '@tauri-apps/api/window';
import Preferences from './Preferences.svelte';
import Downloads from './Downloads.svelte';
import QrScanner from './QrScanner.svelte';
import Tooltips from './Tooltips.svelte';
import {searchEngines} from './searchEngines';
import {cleanPageLink,scanLink} from './page-tools.mjs';
import appIcon from './drift-icon.png';
import {readSession,writeSession,rememberClosed,reopenTab,nextTabId,type ClosedTab,type SessionTab} from './session';
type Tab=SessionTab&{loading?:boolean;loadProgress?:number};
type Pin={url:string;title:string;folder?:string[];icon?:string};
type Layout='side'|'top';
const native=typeof window!=='undefined'&&'__TAURI_INTERNALS__' in window;
const chromeWindow=native?getCurrentWindow():null;
let maximized=false;
function refreshCaption(){if(chromeWindow)void chromeWindow.isMaximized().then(value=>{maximized=value;}).catch(()=>{});}
async function captionAction(action:'minimize'|'maximize'|'close'){
 if(!chromeWindow)return;
 try{
  if(action==='minimize')await chromeWindow.minimize();
  else if(action==='close'){flushSession();await chromeWindow.close();}
  else {await chromeWindow.toggleMaximize();refreshCaption();}
 }catch(error){report(error);}
}
let tabs:Tab[]=[{id:1,url:'',title:'New tab'}], current=1, next=2; let closed:ClosedTab[]=[];
let layout:Layout='side', pins:Pin[]=[], address='', query='', panel='welcome', ready=false;
let settingsSection='Appearance', background='wallpaper', wallpaper='', wallpaperBlur=0, wallpaperAccent='hsl(220 4% 68%)', imageColors=false, profileName='', avatar='', banner='', engine='google', accent='graphite', density='comfortable', toolbar='standard', addressOpen=false, hydrated=false;
let message='', busy=false, surface:HTMLElement, settingsSheet:HTMLElement, field:HTMLInputElement, pinTitle='',pinUrl='',pinIcon='', hoveredPin='';
let queue=Promise.resolve(), version=0, observer:ResizeObserver, timer:ReturnType<typeof setInterval>;
let pinHoverTimer:ReturnType<typeof setTimeout>;
const faviconCache=new Map<string,string>(),titleCache=new Map<string,string>();
const loadTimers=new Map<number,ReturnType<typeof setInterval>>(),loadFinishes=new Map<number,ReturnType<typeof setTimeout>>();
function pageKey(value:string){try{const u=new URL(value);u.hash='';return u.toString();}catch{return ''}}
function originKey(value:string){try{return new URL(value).origin;}catch{return ''}}
function cacheMetadata(){try{
 const raw=JSON.parse(localStorage.getItem('drift-page-metadata-v1')||'{}');
 for(const [key,value] of Object.entries(raw.favicons||{}).slice(-256))if(originKey(key)===key&&valid(value))faviconCache.set(key,value as string);
 for(const [key,value] of Object.entries(raw.titles||{}).slice(-256))if(pageKey(key)===key&&typeof value==='string'&&value.trim())titleCache.set(key,value.slice(0,256));
}catch{}}
function persistMetadata(){try{localStorage.setItem('drift-page-metadata-v1',JSON.stringify({favicons:Object.fromEntries([...faviconCache].slice(-256)),titles:Object.fromEntries([...titleCache].slice(-256))}));}catch{}}
function cacheFavicon(pageUrl:string,iconUrl:string){const origin=originKey(pageUrl);if(!origin||!valid(iconUrl))return;faviconCache.delete(origin);faviconCache.set(origin,iconUrl);persistMetadata();}
function cacheTitle(url:string,title:string){const key=pageKey(url),clean=title.trim().slice(0,256);if(!key||!clean)return;titleCache.delete(key);titleCache.set(key,clean);persistMetadata();}
function startTabLoad(id:number,url:string){
 clearInterval(loadTimers.get(id));clearTimeout(loadFinishes.get(id));
 const cachedFavicon=faviconCache.get(originKey(url)),cachedTitle=titleCache.get(pageKey(url));
 replaceTab(id,{url,title:cachedTitle||host(url),favicon:cachedFavicon||fallbackFavicon(url),loading:true,loadProgress:4});
 const started=Date.now();loadTimers.set(id,setInterval(()=>{const elapsed=Date.now()-started;const progress=Math.min(88,4+Math.log1p(elapsed/420)*23);replaceTab(id,{loading:true,loadProgress:progress});},50));
}
function finishTabLoad(id:number){
 clearInterval(loadTimers.get(id));loadTimers.delete(id);
 replaceTab(id,{loading:false,loadProgress:100});
 clearTimeout(loadFinishes.get(id));loadFinishes.set(id,setTimeout(()=>{replaceTab(id,{loadProgress:undefined});loadFinishes.delete(id);},260));
}
$: active=tabs.find(tab=>tab.id===current) ?? tabs[0];
$: searchLabel=searchEngines.find(item=>item.value===engine)?.label??'Google';
$: pinHost=pinUrl.trim()?host(/^[a-z][a-z0-9+.-]*:\/\//i.test(pinUrl.trim())?pinUrl.trim():'https://'+pinUrl.trim()):'shortcut.com';
$: if(hydrated) persist({layout,pins,setup:ready,background,wallpaper,wallpaperBlur,wallpaperAccent,imageColors,profileName,avatar,banner,engine,accent,density,toolbar});
$: if(hydrated) saveSession(tabs,current,closed);
function saveSession(snapshot:Tab[],selected:number,recent:ClosedTab[]){try{writeSession(localStorage,snapshot,selected,recent);}catch{}}
function flushSession(){if(hydrated)saveSession(tabs,current,closed);}
function persist(prefs:object){try{localStorage.setItem("drift-settings-v1",JSON.stringify(prefs));}catch{message="There is not enough storage to save these settings.";}}
onMount(()=>{
 cacheMetadata();
 try{const raw=localStorage.getItem('drift-settings-v1');if(raw){const s=JSON.parse(raw);layout=s.layout==='top'?'top':'side';pins=Array.isArray(s.pins)?s.pins.filter((p:Pin)=>typeof p.title==='string'&&valid(p.url)):[];ready=s.setup===true;panel=ready?'':'welcome';
   if(['wallpaper','custom','plain'].includes(s.background)) background=s.background;
   wallpaper=typeof s.wallpaper==='string'&&s.wallpaper.startsWith('data:image/')?s.wallpaper:'';
   wallpaperBlur=Number.isFinite(s.wallpaperBlur)?Math.max(0,Math.min(20,s.wallpaperBlur)):0;
   wallpaperAccent=typeof s.wallpaperAccent==='string'&&/^hsl\([\d.]+\s[\d.]+%\s[\d.]+%\)$/.test(s.wallpaperAccent)?s.wallpaperAccent:'hsl(220 4% 68%)';
   imageColors=s.imageColors===true;
   avatar=typeof s.avatar==='string'&&s.avatar.startsWith('data:image/')?s.avatar:'';
   banner=typeof s.banner==='string'&&s.banner.startsWith('data:image/')?s.banner:'';
   profileName=typeof s.profileName==='string'?s.profileName.slice(0,40):'';
   engine=searchEngines.some(item=>item.value===s.engine)?s.engine:'google';
   accent=['sage','sand'].includes(s.accent)?s.accent:'graphite';
   density=s.density==='compact'?'compact':'comfortable';
   toolbar=s.toolbar==='minimal'?'minimal':'standard';
 }}catch{}
 try{
   const restored=readSession(localStorage);
   tabs=restored.tabs.map(tab=>({...tab,favicon:tab.favicon||faviconCache.get(originKey(tab.url)),title:titleCache.get(pageKey(tab.url))||tab.title}));current=restored.current;next=restored.next;closed=restored.closed;
   address=tabs.find(t=>t.id===current)?.url??'';
 }catch{}
 hydrated=true;
 refreshCaption();
 observer=new ResizeObserver(updateGeometry);observer.observe(surface);
 if(native)void invoke('page_state').catch(report);
 if(native)timer=setInterval(async()=>{
   const a=active, v=version;if(!a?.url||a.sleeping||panel==='welcome'||busy||document.hidden)return;
   try{const s=await invoke<{url:string;title:string}>('page_state');if(version!==v||!valid(s.url))return;
     if(s.url!==a.url||s.title&&s.title!==a.title){const title=s.title||host(s.url);replaceTab(a.id,{url:s.url,title});if(s.title)cacheTitle(s.url,s.title);if(document.activeElement!==field)address=s.url;}
   }catch{}
 },900);
 window.addEventListener('drift-shortcut',nativeShortcut);
 window.addEventListener('drift-page-focus',focusPage);
 if(native)downloadTimer=setInterval(loadDownloads,550);
 window.addEventListener('pagehide',flushSession);
 let stopLoad:UnlistenFn|undefined,stopFavicon:UnlistenFn|undefined;
 if(native){
   void listen<{tabId:number;url:string;loading:boolean}>('page-load-state',event=>{
     const {tabId,url,loading}=event.payload;if(!valid(url)||!tabs.some(tab=>tab.id===tabId))return;
     if(loading){startTabLoad(tabId,url);if(tabId===current&&document.activeElement!==field)address=url;}
     else{const tab=tabs.find(item=>item.id===tabId);replaceTab(tabId,{url,title:titleCache.get(pageKey(url))||tab?.title||host(url)});finishTabLoad(tabId);if(tabId===current&&document.activeElement!==field)address=url;}
   }).then(unlisten=>{stopLoad=unlisten;}).catch(()=>{});
   void listen<{tabId:number;pageUrl:string;iconUrl:string}>('page-favicon',event=>{
     const {tabId,pageUrl,iconUrl}=event.payload;if(!valid(pageUrl)||!valid(iconUrl))return;
     cacheFavicon(pageUrl,iconUrl);
     const key=originKey(pageUrl);for(const tab of tabs)if(originKey(tab.url)===key)replaceTab(tab.id,{favicon:iconUrl});
   }).then(unlisten=>{stopFavicon=unlisten;}).catch(()=>{});
 }
 if(ready&&address)sync(address,current);
 return()=>{stopLoad?.();stopFavicon?.();for(const id of loadTimers.keys())clearInterval(loadTimers.get(id));for(const id of loadFinishes.keys())clearTimeout(loadFinishes.get(id));loadTimers.clear();loadFinishes.clear();window.removeEventListener('drift-shortcut',nativeShortcut);window.removeEventListener('pagehide',flushSession);window.removeEventListener('drift-page-focus',focusPage);observer.disconnect();cancelAnimationFrame(geometryFrame);clearTimeout(zoomTimer);if(timer)clearInterval(timer);if(downloadTimer)clearInterval(downloadTimer);};
});
function valid(url:unknown):url is string{try{if(typeof url!=='string')return false;const u=new URL(url);return /^https?:$/.test(u.protocol)&&!!u.hostname&&!u.username&&!u.password;}catch{return false}}
function imageAccent(image:HTMLImageElement){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(!ctx)return 'hsl(220 4% 68%)';
 canvas.width=28;canvas.height=28;ctx.drawImage(image,0,0,28,28);
 const pixels=ctx.getImageData(0,0,28,28).data;
 const bins=Array.from({length:24},()=>({count:0,hue:0,saturation:0,lightness:0}));
 for(let i=0;i<pixels.length;i+=4){
   const r=pixels[i]/255,g=pixels[i+1]/255,b=pixels[i+2]/255,max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min,l=(max+min)/2;
   if(delta<.045||l<.13||l>.9)continue;
   const s=delta/(1-Math.abs(2*l-1));let h=0;
   if(max===r)h=60*(((g-b)/delta)%6);else if(max===g)h=60*((b-r)/delta+2);else h=60*((r-g)/delta+4);
   if(h<0)h+=360;
   const bin=bins[Math.floor(h/15)];bin.count++;bin.hue+=h;bin.saturation+=s;bin.lightness+=l;
 }
 const dominant=bins.reduce((best,bin)=>bin.count>best.count?bin:best,bins[0]);
 if(!dominant.count)return 'hsl(220 4% 68%)';
 const hue=dominant.hue/dominant.count,saturation=Math.min(58,Math.max(34,dominant.saturation/dominant.count*100)),lightness=Math.min(68,Math.max(56,dominant.lightness/dominant.count*100));
 return `hsl(${Math.round(hue)} ${Math.round(saturation)}% ${Math.round(lightness)}%)`;
}
function host(url:string){try{return new URL(url).hostname.replace(/^www\./,'');}catch{return url;}}
function addressParts(value:string){
 try{
  const url=new URL(value);if(!['http:','https:'].includes(url.protocol))return null;
  return {http:url.protocol==='http:',protocol:url.protocol+'//',domain:url.host,tail:value.slice(value.indexOf(url.host)+url.host.length)};
 }catch{return null;}
}
function shortcutFavicon(url:string){
 try{
  const site=new URL(url),day=Math.floor(Date.now()/86400000);
  return `${site.origin}/favicon.ico?drift-day=${day}`;
 }catch{return '';}
}
function fallbackFavicon(url:string){
 try{return `${new URL(url).origin}/favicon.ico`;}catch{return undefined;}
}
function beginPinHover(url:string){clearTimeout(pinHoverTimer);pinHoverTimer=setTimeout(()=>{hoveredPin=url;},1750);}
function endPinHover(url:string){clearTimeout(pinHoverTimer);if(hoveredPin===url)hoveredPin='';}
function target(text:string){const input=text.trim();if(!input)return '';
 if(valid(input))return input;
 if(/^[a-z][a-z0-9+.-]*:\/\//i.test(input))return '';
 if(!/\s/.test(input)&&(/[.]/.test(input)||/^localhost(?::\d+)?(?:\/|$)/.test(input))&&valid('https://'+input))return 'https://'+input;
 if(/^(?:file|javascript|data|blob|about|tauri):/i.test(input))return '';
 return (searchEngines.find(item=>item.value===engine)?.searchUrl??searchEngines[0].searchUrl)+encodeURIComponent(input);
}
type Clip={x:number;y:number;width:number;height:number};
type ViewRect=Clip&{clip:(Clip&{radius:number})|null};
type DownloadEntry={id:number;name:string;state:'in_progress'|'completed'|'interrupted'|'cancelled';received_bytes:number;total_bytes:number|null};
let split:[number,number]|null=null, splitRatio=.5, spotMenu:{id:number;x:number;y:number}|null=null;
let downloadEntries:DownloadEntry[]=[], downloadTimer:ReturnType<typeof setInterval>|undefined, geometryFrame=0;
let downloadsSheet:HTMLElement, tabMenu:HTMLElement;
let downloadPosition={x:0,y:0};
function placeDownloads(){
 const button=document.querySelector('.downloads-button'), r=button?.getBoundingClientRect();
 const width=Math.min(324,window.innerWidth-24);
 downloadPosition={x:Math.max(12,Math.min(window.innerWidth-width-12,(r?.right??window.innerWidth-12)-width+26)),
                   y:Math.round((r?.bottom??43)+10)};
}
function resizeChrome(){refreshCaption();if(panel==='downloads'){placeDownloads();void tick().then(updateGeometry);}else updateGeometry();}
function focusOverlay(node:HTMLElement|undefined){
 if(node?.isConnected)node.focus({preventScroll:true});
}
function bounds(id=current){
 if(!surface)return null;
 const r=surface.getBoundingClientRect();
 const overlay=panel==='settings'?settingsSheet:panel==='downloads'?downloadsSheet:spotMenu?tabMenu:null;
 const s=overlay?.getBoundingClientRect(),radius=overlay?parseFloat(getComputedStyle(overlay).borderTopLeftRadius)||0:0;
 function slot(side:number):ViewRect {
   const cut=split?Math.round(r.width*splitRatio):r.width, gap=split?8:0;
   const off=side===1?cut+gap:0, width=side===1?r.width-off:Math.max(1,cut-gap);
   const x=Math.round(r.x+off),y=Math.round(r.y);
   return {x,y,width:Math.max(1,Math.round(width)),height:Math.max(1,Math.round(r.height)),
     clip:s?{x:s.x-x,y:s.y-y,width:s.width,height:s.height,radius}:null};
 }
 const side=split?.[1]===id?1:0, mate=split?.includes(id)?tabs.find(t=>t.id===split?.[1-side]):undefined;
 return {...slot(side),companion:mate?.url?{...slot(1-side),tabId:mate.id,address:mate.url,navigate:pendingNavigation.get(mate.id)===mate.url}:null};
}
function updateGeometry(){
 cancelAnimationFrame(geometryFrame);
 geometryFrame=requestAnimationFrame(()=>{const size=bounds();if(native&&active?.url&&!active.sleeping&&panel!=='welcome'&&!busy&&size)void invoke('page_rect',size).catch(()=>{});});
}
function clearSplit(){if(split)split=null;}
function closeTabMenu(){if(!spotMenu)return;spotMenu=null;void tick().then(updateGeometry);}
function showTabMenu(e:MouseEvent|KeyboardEvent,tab:Tab){
 e.preventDefault();
 if(!tab.url||!ready||panel)return;
 const r=(e.currentTarget as HTMLElement).getBoundingClientRect();
 spotMenu={id:tab.id,x:Math.max(8,Math.min(window.innerWidth-228,e instanceof MouseEvent?e.clientX:r.left)),y:Math.max(8,Math.min(window.innerHeight-192,e instanceof MouseEvent?e.clientY:r.bottom))};
 void tick().then(()=>{focusOverlay(tabMenu);updateGeometry();});
}
function applySplit(id:number){
 if(split?.includes(id)){clearSplit();sync(active.url);return;}
 if(id===current||!active.url||active.sleeping||!tabs.find(t=>t.id===id)?.url)return;
 if(tabs.find(t=>t.id===id)?.sleeping)replaceTab(id,{sleeping:undefined});
 split=[current,id];splitRatio=.5;sync(active.url);
}
function resizeSplit(e:PointerEvent){
 const el=e.currentTarget as HTMLElement;
 if(e.type==='pointerdown'){e.preventDefault();el.setPointerCapture(e.pointerId);}
 if(!el.hasPointerCapture(e.pointerId)||!surface)return;
 const r=surface.getBoundingClientRect();
 splitRatio=Math.min(.75,Math.max(.25,(e.clientX-r.x)/r.width));
 updateGeometry();
}
function resizeByKey(e:KeyboardEvent){
 if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
 e.preventDefault();splitRatio=Math.min(.75,Math.max(.25,splitRatio+(e.key==='ArrowRight'?.04:-.04)));updateGeometry();
}
function focusPage(e:Event){
 const id=(e as CustomEvent<number>).detail;
 if(panel==='settings'||panel==='downloads'){dismiss();return;}
 if(spotMenu){closeTabMenu();return;}
 if(!split?.includes(id)||id===current||panel)return;
 const tab=tabs.find(t=>t.id===id);if(tab)selectTab(tab);
}
let pollingDownloads=false;
async function loadDownloads(){
 if(!native||pollingDownloads||panel!=='downloads'||document.hidden)return;
 pollingDownloads=true;
 try{downloadEntries=await invoke<DownloadEntry[]>('downloads_list');}catch{}finally{pollingDownloads=false;}
}
let scanSnapshot:Blob|null=null, capturePending=false;
async function scanQr(){
 if(!ready||capturePending||panel)return;
 const id=current, request=version;
 if(!native||!active.url||active.sleeping){scanSnapshot=null;openPanel('scan');return;}
 capturePending=true;
 try{
   await queue;
   if(current!==id||request!==version||panel)return;
   const raw=await invoke<ArrayBuffer|number[]>('page_capture');
   if(current!==id||request!==version||panel)return;
   scanSnapshot=new Blob([Array.isArray(raw)?Uint8Array.from(raw):raw],{type:'image/png'});
   openPanel('scan');
 }catch{
   if(current===id&&request===version&&!panel){scanSnapshot=null;openPanel('scan');message='Could not capture the page. You can still choose an image.';}
 }finally{capturePending=false;}
}
async function copyCleanLink(id:number){
 const tab=tabs.find(t=>t.id===id);
 let url=tab?.url||'';
 // Use the browser's current URL when address changes have already reached the chrome.
 if(id===current&&address===active.url)url=active.url;
 const cleaned=cleanPageLink(url);
 if(!cleaned){message='No website link to copy.';return;}
 try{await navigator.clipboard.writeText(cleaned);message=cleaned===url?'Link copied.':'Link copied without tracking tags.';}
 catch{message='Could not write to the clipboard.';}
}
function openScannedLink(url:string){
 if(!scanLink(url))return;
 scanSnapshot=null;newTab();go(url);
}

function toggleDownloads(){if(!ready)return;if(panel==='downloads'){dismiss();return;}openPanel('downloads');void loadDownloads();}

function observeSheet(node:HTMLElement){
 const resize=new ResizeObserver(updateGeometry);resize.observe(node);
 return {destroy:()=>resize.disconnect()};
}
function report(e:unknown){message=typeof e==='string'?e:e instanceof Error?e.message:'The page could not be opened.';}
function replaceTab(id:number,change:Partial<Tab>){tabs=tabs.map(t=>t.id===id?{...t,...change}:t);}

const pendingNavigation=new Map<number,string>();
function sync(addr='',id=current){
 const v=++version;busy=true;
 queue=queue.catch(()=>{}).then(async()=>{
   if(v!==version)return;await tick();if(v!==version)return;
   try{
     if(!native)return;
     const size=bounds(id);
     if(addr&&size&&!tabs.find(t=>t.id===id)?.sleeping){
       const navigate=pendingNavigation.get(id)===addr;
       await invoke('page_show',{address:addr,tabId:id,navigate,...size});
       await invoke('page_rect',size);
       const mate=size.companion;if(mate?.navigate&&pendingNavigation.get(mate.tabId)===mate.address)pendingNavigation.delete(mate.tabId);
       if(navigate&&pendingNavigation.get(id)===addr)pendingNavigation.delete(id);
     }else await invoke('page_hide');
   }catch(e){if(v===version){await invoke('page_hide').catch(()=>{});if(v===version)report(e);}}
   finally{if(v===version)busy=false;}
 });
}
function dropPage(id:number){
 pendingNavigation.delete(id);
 clearInterval(loadTimers.get(id));loadTimers.delete(id);clearTimeout(loadFinishes.get(id));loadFinishes.delete(id);
 if(native)queue=queue.catch(()=>{}).then(()=>invoke('page_drop',{tabId:id})).then(()=>{},report);
}
function selectTab(tab:Tab){if(tab.id===current&&!panel&&!tab.sleeping)return;if(tab.sleeping)replaceTab(tab.id,{sleeping:undefined});if(split&&!split.includes(tab.id))clearSplit();spotMenu=null;if(panel==="scan")scanSnapshot=null;current=tab.id;address=tab.url;panel='';message='';sync(tab.url,tab.id);}
function sleepTab(id:number){
 const tab=tabs.find(t=>t.id===id);if(!tab?.url||tab.sleeping)return;
 const paired=!!split?.includes(id);if(paired)clearSplit();
 replaceTab(id,{sleeping:true});dropPage(id);
 if(id===current||paired)sync(active.url);
}
function wakeTab(id:number){const tab=tabs.find(t=>t.id===id);if(tab?.sleeping)selectTab(tab);}
function runTabMenuKeys(e:KeyboardEvent){
 if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
 const items=Array.from(tabMenu?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[]);
 if(!items.length)return;
 e.preventDefault();const at=items.indexOf(document.activeElement as HTMLButtonElement);
 items[(at<0?(e.key==='ArrowDown'?0:items.length-1):(at+(e.key==='ArrowDown'?1:-1)+items.length)%items.length)].focus();
}
function newTab(){const id=nextTabId(tabs,next);next=id+1;const tab={id,title:'New tab',url:''};tabs=[...tabs,tab];selectTab(tab);void tick().then(()=>field?.focus());}
function closeTab(id:number){const i=tabs.findIndex(t=>t.id===id);if(i<0)return;closed=rememberClosed(closed,tabs[i],i);const paired=!!split?.includes(id);if(paired)clearSplit();dropPage(id);tabs=tabs.filter(t=>t.id!==id);if(!tabs.length){newTab();return;}if(current===id)selectTab(tabs[Math.min(i,tabs.length-1)]);else if(paired)sync(active.url);}
function reopenClosed(){
 const state=reopenTab(tabs,closed,next);if(!state)return;
 tabs=state.tabs;closed=state.closed;next=state.next;
 const tab=tabs.find(t=>t.id===state.current);if(tab)selectTab(tab);
}
function go(text:string){const u=target(text);if(!u){if(text.trim())message='Enter an HTTP or HTTPS address, or search the web.';return;}
 scanSnapshot=null;panel='';message='';query='';addressOpen=false;address=u;pendingNavigation.set(current,u);replaceTab(current,{sleeping:undefined});startTabLoad(current,u);sync(u);
}
function home(){scanSnapshot=null;clearSplit();dropPage(current);panel='';message='';address='';replaceTab(current,{url:'',title:'New tab',sleeping:undefined});sync();}
function openPanel(name:string){
 spotMenu=null;if(name!=='scan')scanSnapshot=null;if(name==='pin')pinIcon='';if(name==='downloads')placeDownloads();
 panel=name;message='';sync((name==='settings'||name==='downloads')&&ready?active.url:'');
 if(name==='settings'||name==='downloads')void tick().then(()=>{
   if(panel===name)focusOverlay(name==='settings'?settingsSheet:downloadsSheet);
 });
}
function dismiss(){if(panel==='scan')scanSnapshot=null;panel='';message='';sync(active.url);}

function finish(){ready=true;dismiss();}
async function nav(op:string){if(!active.url||panel||busy||!native)return;try{await invoke(op);}catch(e){report(e);}}
function pinCurrent(){if(!active.url)return;if(!pins.some(p=>p.url===active.url))pins=[...pins,{url:active.url,title:active.title}];}
function addPin(){const u=pinUrl.includes('://')?pinUrl.trim():'https://'+pinUrl.trim();if(!valid(u)){message='Enter a valid website address.';return;}if(!pins.some(p=>p.url===u))pins=[...pins,{url:u,title:pinTitle.trim()||host(u),...(pinIcon?{icon:pinIcon}:{})}];pinTitle='';pinUrl='';pinIcon='';dismiss();}
async function importPins(){if(!native){message='Import is available in the Windows app.';return;}
 try{const imported=await invoke<Pin[]>('import_bookmarks');const have=new Set(pins.map(p=>p.url));const added=imported.filter(p=>valid(p.url)&&!have.has(p.url)&&(have.add(p.url),true));pins=[...pins,...added];message=added.length?'Added '+added.length+' bookmark'+(added.length===1?'':'s')+'.':'No new bookmarks imported.';}catch(e){report(e);}
}

async function updateImage(e:Event,kind:'wallpaper'|'avatar'|'banner'|'shortcut'){
 const input=e.currentTarget as HTMLInputElement, file=input.files?.[0];input.value='';
 if(!file)return;
 if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type)||file.size>16*1024*1024){message='Choose a PNG, JPG, WebP or GIF under 16 MB.';return;}
 const link=URL.createObjectURL(file);
 try{
   const source=new Image();source.src=link;await source.decode();
   if(!source.naturalWidth||!source.naturalHeight||source.naturalWidth*source.naturalHeight>50_000_000)throw Error('Choose an image under 50 megapixels.');
   const max=kind==='wallpaper'?1600:kind==='banner'?1152:kind==='shortcut'?128:256;
   const scale=Math.min(1,max/Math.max(source.naturalWidth,source.naturalHeight)), canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(source.naturalWidth*scale));canvas.height=Math.max(1,Math.round(source.naturalHeight*scale));
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Drift could not open that image.');
   ctx.drawImage(source,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL('image/webp',.84);
   if(data.length>1_500_000)throw Error('Choose a smaller image.');
   if(kind==='wallpaper'){wallpaper=data;background='custom';wallpaperAccent=imageAccent(source);imageColors=true;}
   else if(kind==='banner')banner=data;
   else if(kind==='shortcut')pinIcon=data;
   else avatar=data;
   message='';
 }catch(e){report(e);}finally{URL.revokeObjectURL(link);}
}

let zoomToast='', zoomTimer: ReturnType<typeof setTimeout>;
async function pageZoom(change:number){
 if(!native||!active.url||active.sleeping||panel)return;
 const id=current;
 try{
  const value=await invoke<number>('page_zoom',{change});
  if(id!==current)return;
  clearTimeout(zoomTimer);
  zoomToast='Zoom '+value+'%';
  zoomTimer=setTimeout(()=>zoomToast='',1400);
 }catch(e){report(e);}
}
function runShortcut(action:string) {
 switch(action) {
  case 'new': newTab(); break;
  case 'downloads': toggleDownloads(); break;
  case 'scan-qr': void scanQr(); break;
  case 'zoom-in':void pageZoom(1);break;case 'zoom-out':void pageZoom(-1);break;case 'zoom-reset':void pageZoom(0);break;
  case 'close': closeTab(current); break;
  case 'reopen': reopenClosed(); break;
  case 'next':
  case 'previous': {
   if(tabs.length<2)return;
   const at=tabs.findIndex(tab=>tab.id===current), step=action==='next'?1:-1;
   selectTab(tabs[(at+step+tabs.length)%tabs.length]); break;
  }
  case 'address': void revealAddress(); break;
  case 'hide-address': addressOpen=false; break;
  case 'reload': if(active.url)void nav('page_reload'); break;
 }
}
async function revealAddress(){if(toolbar==='minimal')addressOpen=true;await tick();field?.focus();field?.select();}
function toggleAddress(){if(addressOpen)addressOpen=false;else void revealAddress();}
function addressClickAway(e:PointerEvent){
 const el=e.target;if(!(el instanceof Element))return;
 if(spotMenu&&!el.closest('.tab-menu'))closeTabMenu();
 if(panel==='downloads'&&!el.closest('.downloads-sheet,.downloads-button'))dismiss();
 else if(panel==='settings'&&!el.closest('.settings-sheet,.profile-button,.home-options,.select-popover')){if(ready)dismiss();else openPanel('welcome');}
 if(addressOpen&&!el.closest('.chrome,.compact-address'))addressOpen=false;
}
function addressBlur(){if(addressOpen)addressOpen=false;}
function nativeShortcut(e:Event){runShortcut((e as CustomEvent<string>).detail);}
function middleTab(e:MouseEvent,id:number){if(e.button===1){e.preventDefault();closeTab(id);}}
function keys(e:KeyboardEvent){
 const k=e.key.toLowerCase();
 if(spotMenu&&(k==='arrowdown'||k==='arrowup')){runTabMenuKeys(e);return;}
 if(k==='escape'&&spotMenu){e.preventDefault();closeTabMenu();return;}
 if((e.ctrlKey||e.metaKey)&&!e.altKey){
  const action=k==='tab'?(e.shiftKey?'previous':'next'):k==='t'&&e.shiftKey?'reopen':k==='y'&&e.shiftKey?'scan-qr':native&&active.url&&(k==='='||k==='+')?'zoom-in':!e.shiftKey?({l:'address',t:'new',w:'close',r:'reload',j:'downloads',...(native&&active.url?{'-':'zoom-out','0':'zoom-reset'}:{})} as Record<string,string>)[k]:undefined;
  if(action){e.preventDefault();if(!e.repeat||k==='tab')runShortcut(action);}
 }else if(k==='escape'&&addressOpen){addressOpen=false;}else if(k==='escape'&&panel&&panel!=='welcome'&&!document.querySelector('.select-popover')&&!(e.target instanceof Element && e.target.closest('select')) && !document.querySelector('.preferences select:open')){dismiss();}
}

</script>
{#snippet caption(showProfile=false)}
  <div class="caption-drag" data-tauri-drag-region aria-hidden="true"></div>
  {#if showProfile}{@render profile()}{/if}
  <div class="caption-buttons" role="group" aria-label="Window controls">
    <button type="button" title="Minimize" aria-label="Minimize window" on:click={()=>captionAction('minimize')}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5h10"/></svg></button>
    <button type="button" title={maximized?'Restore down':'Maximize'} aria-label={maximized?'Restore window':'Maximize window'} on:click={()=>captionAction('maximize')}><svg viewBox="0 0 16 16" aria-hidden="true">{#if maximized}<path d="M6.5 5.5v-2h6v6h-2"/><rect x="3.5" y="5.5" width="7" height="7" rx=".6"/>{:else}<rect x="3.5" y="3.5" width="9" height="9" rx=".7"/>{/if}</svg></button>
    <button class="caption-close" type="button" title="Close" aria-label="Close window" on:click={()=>captionAction('close')}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8"/></svg></button>
  </div>
{/snippet}
<svelte:window on:keydown={keys} on:pointerdown|capture={addressClickAway} on:blur={addressBlur} on:resize={resizeChrome}/>
{#snippet navigation()}
<div class="navigation"><button title="Go back" aria-label="Go back" disabled={!active.url||!!panel} on:click={()=>nav('page_back')}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg></button><button title="Go forward" aria-label="Go forward" disabled={!active.url||!!panel} on:click={()=>nav('page_forward')}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg></button><button title="Reload" aria-label="Reload" disabled={!active.url||!!panel} on:click={()=>nav('page_reload')}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.34 6.34"/><path d="M20 4v7h-7"/></svg></button></div>
{/snippet}
{#snippet downloadsButton()}
<button class="downloads-button" aria-label="Downloads" aria-expanded={panel==='downloads'} title="Downloads (Ctrl+J)" on:click={toggleDownloads}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/></svg></button>
{/snippet}
{#snippet profileButton()}
<button class="profile-button" aria-label="Open profile settings" title="Profile" on:click={()=>{settingsSection='Profile';openPanel('settings');}}>{#if avatar}<img src={avatar} alt=""/>{:else}{(profileName.trim().slice(0,1)||'D').toUpperCase()}{/if}</button>
{/snippet}
{#snippet wallpaperSettings()}
<button class="home-options" title="Customize new tab" aria-label="Customize new tab" on:click={()=>{settingsSection='Appearance';openPanel('settings');}}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.98 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.62 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 8.98a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 8.96 4.62 1.7 1.7 0 0 0 10 3.06V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.38 9c.12.38.42.7.79.85.3.12.63.15.95.15H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.03z"/></svg></button>
{/snippet}
{#snippet profile()}
<div class="profile-actions">{@render downloadsButton()}{@render profileButton()}</div>
{/snippet}

<div class="browser" class:top={layout==='top'} class:compact={density==='compact'} class:minimal={toolbar==='minimal'} class:address-open={toolbar==='minimal'&&addressOpen} class:native-frame={native} data-accent={accent} data-image-colors={imageColors&&background==='custom'&&!!wallpaper} style:--image-accent={wallpaperAccent}>
  {#if toolbar!=='minimal'||addressOpen}
  <header class="chrome">
    {#if toolbar!=='minimal'}
    {@render navigation()}
    {/if}
    <form class="address" on:submit|preventDefault={()=>go(address)}><svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8" cy="8" r="4.8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m12 12 4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><span class="address-value">{#if addressParts(address)}{@const parts=addressParts(address)}{#if parts.http}<span class="address-http">{parts.protocol}</span>{/if}<span class="address-domain">{parts.domain}</span><span class="address-tail">{parts.tail}</span>{/if}<input aria-label="Address and search" placeholder="Search or enter an address" bind:value={address} bind:this={field}/></span><button type="button" class="pin-current" title="Pin this page" aria-label="Pin this page" disabled={!active.url||!!panel||pins.some(p=>p.url===active.url)} on:click={pinCurrent}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.7 5.45 6.02.88-4.36 4.24 1.03 5.99L12 16.73l-5.39 2.83 1.03-5.99L3.28 9.33l6.02-.88z"/></svg></button></form>
    {#if toolbar!=='minimal'||active.url||panel==='welcome'}{@render profile()}{/if}
    {#if native&&layout==='side'}{@render caption()}{/if}
  </header>
  {/if}
  <aside class="tab-zone" aria-label="Tabs">
    {#if toolbar==='minimal'}<div class="compact-actions">
      {@render navigation()}
      <button class="compact-address" aria-label="Show address bar" title="Address (Ctrl+L)" on:click={toggleAddress}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/></svg></button>
    </div>{/if}
    {#if layout==='side'}<div class="rail-head"><span>Tabs</span><button aria-label="New tab" title="New tab (Ctrl+T)" on:click={newTab}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>{#if toolbar==='minimal'&&!native&&!addressOpen&&(active.url||panel==='welcome')}{@render profile()}{/if}</div>{/if}
    <div class="tabs">{#each tabs as tab (tab.id)}<div class="tab" role="group" aria-label={tab.title+' tab'} class:active={current===tab.id} class:sleeping={!!tab.sleeping} class:loading={!!tab.loading} style={`--load-progress:${tab.loadProgress??0}%`} on:contextmenu={(e)=>showTabMenu(e,tab)}><button class="tab-title" on:contextmenu={(e)=>{e.stopPropagation();showTabMenu(e,tab);}} on:keydown={(e)=>{if(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10"))showTabMenu(e,tab);}} on:auxclick={(e)=>middleTab(e,tab.id)} on:mousedown={(e)=>{if(e.button===1)e.preventDefault();}} aria-current={current===tab.id?'page':undefined} title={tab.sleeping?tab.title+' (asleep)':tab.title} on:click={()=>selectTab(tab)}><span class="tab-icon" class:loading={!!tab.loading} aria-hidden="true">{#if tab.sleeping}<svg class="icon" viewBox="0 0 24 24"><path d="M19.7 15.8a8.2 8.2 0 0 1-11.5-11A8.3 8.3 0 1 0 19.7 15.8Z"/></svg>{:else if tab.favicon}<img src={tab.favicon} alt="" on:error={()=>replaceTab(tab.id,{favicon:undefined})} />{:else if tab.url}{host(tab.url).slice(0,1).toUpperCase()}{:else}<img src={appIcon} alt="" />{/if}</span><span>{tab.title}</span></button><button class="close" aria-label={'Close '+tab.title} on:click={()=>closeTab(tab.id)}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>{/each}</div>
    {#if layout==='top'}<button class="new-top" title="New tab (Ctrl+T)" aria-label="New tab" on:click={newTab}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>{/if}
    {#if !native&&layout==='top'&&toolbar==='minimal'&&!addressOpen&&(active.url||panel==='welcome')}{@render profile()}{/if}
    {#if native&&layout==='top'}{@render caption(toolbar==='minimal'&&!addressOpen&&(!!active.url||panel==='welcome'))}{/if}
  </aside>
  {#if native&&layout==='side'&&toolbar==='minimal'&&!addressOpen}
  <div class="side-caption">{@render caption(!!active.url||panel==='welcome')}</div>
  {/if}
  {#if zoomToast}<div class="zoom-note" role="status">{zoomToast}</div>{/if}
{#if spotMenu}
<div class="tab-menu" role="group" aria-label="Tab actions" tabindex="-1" bind:this={tabMenu} style:left={spotMenu.x+'px'} style:top={spotMenu.y+'px'}>
  <button disabled={!split?.includes(spotMenu.id)&&(spotMenu.id===current||!active.url||!!active.sleeping)} on:click={()=>{if(spotMenu){const id=spotMenu.id;closeTabMenu();applySplit(id);}}}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2"/><path d="M12 5v14"/></svg>{split?.includes(spotMenu.id)?'Exit split view':'Open beside current tab'}</button>
  <button on:click={()=>{if(spotMenu){const id=spotMenu.id;closeTabMenu();if(tabs.find(t=>t.id===id)?.sleeping)wakeTab(id);else sleepTab(id);}}}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.7 15.8a8.2 8.2 0 0 1-11.5-11A8.3 8.3 0 1 0 19.7 15.8Z"/></svg>{tabs.find(t=>t.id===spotMenu?.id)?.sleeping?'Wake tab':'Sleep tab'}</button>

  <button on:click={()=>{if(spotMenu){const id=spotMenu.id;closeTabMenu();void copyCleanLink(id);}}}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M15 5H7a2 2 0 0 0-2 2v8"/></svg>Copy clean link</button>
  {#if spotMenu.id===current}<button disabled={capturePending} on:click={()=>{closeTabMenu();void scanQr();}}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/><rect x="8" y="8" width="3" height="3" rx=".5"/><path d="M15 8h1v3m-8 4h3v1m4-2v2h1"/></svg>Scan QR code</button>{/if}
  {#if native&&spotMenu.id===current}
  <div class="zoom-controls" role="group" aria-label="Page zoom"><span>Zoom</span><button type="button" aria-label="Zoom out" title="Zoom out (Ctrl+-)" on:click={()=>pageZoom(-1)}>−</button><button type="button" aria-label="Reset zoom" title="Reset zoom (Ctrl+0)" on:click={()=>pageZoom(0)}>100%</button><button type="button" aria-label="Zoom in" title="Zoom in (Ctrl++)" on:click={()=>pageZoom(1)}>+</button></div>
  {/if}

</div>
{/if}

  <main bind:this={surface} class:website={!!active.url&&panel!=='welcome'}>
  {#if panel==='welcome'}
    <section class="setup" transition:fade={{duration:180}}>
      <div class="setup-panel">
        <p class="setup-brand"><img src={appIcon} alt="" aria-hidden="true"/>Drift</p>
        <h1>Set up Drift</h1>
        <p class="setup-copy">Choose where your tabs live. You can change this later in Settings.</p>
        <div class="layouts" aria-label="Tab layout">
          <button class:chosen={layout==='side'} aria-pressed={layout==='side'} on:click={()=>layout='side'}><span class="diagram side-art" aria-hidden="true"></span>Side tabs</button>
          <button class:chosen={layout==='top'} aria-pressed={layout==='top'} on:click={()=>layout='top'}><span class="diagram top-art" aria-hidden="true"></span>Top tabs</button>
        </div>
        <div class="setup-actions"><button class="primary" on:click={finish}>Continue <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button><button class="text-button" on:click={()=>{settingsSection='Shortcuts';openPanel('settings');}}>Import bookmarks</button></div>
      </div>
    </section>
  {:else if !active.url}
    <section class="home scene" class:fogline={background==='wallpaper'||background==='custom'&&!wallpaper} class:plain={background==='plain'} transition:fade={{duration:180}}>
      <div class="scene-background" aria-hidden="true" style:--wallpaper-blur={`${wallpaperBlur}px`}>{#if background==='custom'&&wallpaper}<img src={wallpaper} alt=""/>{/if}</div>
      {#if toolbar==='minimal'}
      <div class="wallpaper-actions" role="group" aria-label="New tab controls">
        {@render profileButton()}
        {@render wallpaperSettings()}
        {@render downloadsButton()}
      </div>
      {:else}
        {@render wallpaperSettings()}
      {/if}
      <div class="home-inner">
        <div class="home-brand" aria-label="Drift"><span>Drift</span></div>
        <form class="home-search" on:submit|preventDefault={()=>go(query)}><svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true"><circle cx="8" cy="8" r="4.8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m12 12 4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><input aria-label="Search or go to a site" bind:value={query} placeholder={'Search '+searchLabel+' or enter a URL'} /><button class:show-go={query.trim().length>0} title="Search" aria-label="Search"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></form>
        <div class="quick-grid" aria-label="Pinned sites">
          {#each pins as p (p.url)}<div class="pin" role="group" aria-label={p.title+' shortcut'} class:remove-visible={hoveredPin===p.url} on:pointerenter={()=>beginPinHover(p.url)} on:pointerleave={()=>endPinHover(p.url)}><button class="pin-main" title={(p.folder?.join(' / ')||'')+' '+p.url} on:click={()=>go(p.url)}><b>{#if p.icon}<img src={p.icon} alt=""/>{:else}<img src={shortcutFavicon(p.url)} alt="" on:error={(event)=>{(event.currentTarget as HTMLImageElement).style.display='none';}}/><span class="pin-fallback">{host(p.url).slice(0,1).toUpperCase()}</span>{/if}</b><span>{p.title}</span></button><button title="Remove shortcut" class="remove-pin" aria-label={'Unpin '+p.title} on:click={()=>pins=pins.filter(a=>a.url!==p.url)}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>{/each}
          <button class="quick-add" class:inline-add={pins.length>0} aria-label="Pin a site" title="Pin a site" on:click={()=>openPanel('pin')}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>{#if !pins.length}<span>Pin a site</span>{/if}</button>
        </div>
      </div>
    </section>
  {:else if active.sleeping}
    <section class="sleep-empty"><h1>Tab asleep</h1><button class="text-button" on:click={()=>wakeTab(current)}>Wake tab</button></section>
  {:else if !native}
    <section class="sheet"><h1>{active.title}</h1><p>Web pages open in the installed Windows app.</p><button class="text-button" on:click={home}>Return to new tab</button></section>
  {/if}
{#if split&&active.url}
<button class="split-divider" style:left={(splitRatio*100)+'%'} aria-label="Resize split view; use left and right arrows" on:pointerdown={resizeSplit} on:pointermove={resizeSplit} on:keydown={resizeByKey}></button>
{/if}
  {#if panel==='settings'}
<div class="main-overlay settings-overlay" class:over-site={!!active.url} transition:fade={{duration:170}}><div class="settings-sheet" transition:scale={{start:0.985,duration:190}} use:observeSheet bind:this={settingsSheet} tabindex="-1">
    <Preferences bind:section={settingsSection} bind:layout bind:background bind:wallpaper bind:wallpaperBlur bind:profileName bind:avatar bind:banner bind:engine bind:density bind:toolbar bind:accent bind:imageColors {wallpaperAccent} {importPins} {updateImage} pinCount={pins.length} dismiss={()=>ready?dismiss():openPanel('welcome')}/>
  </div></div>
{:else if panel==='pin'}
<div class="main-overlay shortcut-overlay pin-overlay" transition:fade={{duration:160}}>
    <section class="sheet shortcut-sheet" transition:fly={{y:8,duration:180}}>
      <header class="sheet-head"><button class="icon-button" on:click={dismiss} aria-label="Back"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button><h1>Add shortcut</h1></header>

      <form class="shortcut-form" on:submit|preventDefault={addPin}>
        <div class="shortcut-preview">
          <span class="shortcut-icon">{#if pinIcon}<img src={pinIcon} alt=""/>{:else}<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><ellipse cx="12" cy="12" rx="4" ry="9"/></svg>{/if}</span>
          <div class="shortcut-text"><strong>{pinTitle.trim()||'Shortcut Name'}</strong><span>{pinHost}</span></div>
          <label class="select-icon"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 20"/></svg>Select icon<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" on:change={(e)=>updateImage(e,'shortcut')}/></label>
        </div>
        <label class="shortcut-field">Name <input class="shortcut-input" bind:value={pinTitle} maxlength="8" placeholder="Example"/></label>
        <label class="shortcut-field">Website address <input class="shortcut-input" bind:value={pinUrl} placeholder="example.com" required/></label>
        <button class="create-button" type="submit">Create</button>
      </form>
    </section>
  </div>
{:else if panel==='scan'}
<div class="main-overlay shortcut-overlay" transition:fade={{duration:160}} on:click={(e)=>{if(e.target===e.currentTarget)dismiss();}} role="presentation">
  <section class="sheet shortcut-sheet qr-sheet" transition:fly={{y:8,duration:180}}>
    {#if message}<p class="capture-message" role="status">{message}</p>{/if}
    <QrScanner snapshot={scanSnapshot} onOpen={openScannedLink} onClose={dismiss}/>
  </section>
</div>
{/if}
  {#if message&&panel!=="scan"}<div class="notice" role="status" transition:fade={{duration:140}}>{message}<button class="text-button" aria-label="Dismiss message" on:click={()=>message=''}><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>{/if}
  </main>
  {#if panel==='downloads'}
    <div class="downloads-sheet" transition:fly={{y:-6,duration:150}} bind:this={downloadsSheet} use:observeSheet tabindex="-1" style:left={downloadPosition.x+'px'} style:top={downloadPosition.y+'px'} style:--available={(Math.max(90,window.innerHeight-downloadPosition.y-12))+'px'}>
      <Downloads entries={downloadEntries} onDismiss={dismiss}/>
    </div>
  {/if}
  <Tooltips/>
</div>
<style>
:global(*){box-sizing:border-box}
:global(html){color-scheme:dark;background:#111214;color:#e7e9ec;font:13px/1.45 'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
:global(body){margin:0;min-width:390px}
:global(button),:global(input),:global(select){font:inherit;color:inherit}
:global(button){cursor:pointer}
:global(button:disabled){cursor:default;opacity:.35}
:global(button:focus-visible),:global(input:focus-visible),:global(select:focus-visible){outline:2px solid #7d9db8;outline-offset:1px}
:global(::-webkit-scrollbar){width:10px;height:10px}
:global(::-webkit-scrollbar-thumb){background:#3a3d42;border:3px solid transparent;background-clip:content-box;border-radius:6px}
:global(::-webkit-scrollbar-track){background:transparent}
.browser{--bg:#171819;--surface:#1d1e20;--surface-2:#292a2c;--line:#303133;--line-soft:#27282a;--ink:#edeeef;--muted:#a0a2a5;--accent:#b1b3b7;display:grid;grid-template-columns:200px minmax(0,1fr);grid-template-rows:44px minmax(0,1fr);height:100vh;height:100dvh;overflow:hidden;background:var(--bg)}
.browser[data-accent=graphite]{--accent:#b1b3b7}
.browser[data-accent=sage]{--accent:#9aaf92}
.browser[data-accent=sand]{--accent:#c3a77e}
.browser.top{grid-template-columns:minmax(0,1fr);grid-template-rows:44px 38px minmax(0,1fr)}
.browser.compact{grid-template-rows:38px minmax(0,1fr)}
.browser.top.compact{grid-template-rows:38px 34px minmax(0,1fr)}
.chrome{grid-column:1/-1;display:flex;align-items:center;gap:8px;background:#1c1e22;border-bottom:1px solid #303238;padding:0 10px;z-index:2}
.chrome button,.tab-zone button,.text-button{background:none;border:0;border-radius:5px}
.chrome button:hover:not(:disabled){background:#25282c}
.rail-head button:hover,.new-top:hover{background:#25282c}
.icon{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.navigation{display:flex;gap:1px}
.navigation button,.address button{width:28px;height:28px;display:grid;place-items:center;color:#b2b6bd}
.navigation button:disabled{opacity:.3}
.address{display:flex;align-items:center;gap:7px;flex:1;min-width:0;height:30px;border:1px solid var(--line);border-radius:6px;padding:0 3px 0 9px;background:#141619;color:#9299a2;transition:border-color .12s,background-color .12s}
.address:focus-within{border-color:#4c5661;background:#17181b}
.address>svg{opacity:.65;flex:none}
.address input{border:0;background:none;outline:none;min-width:45px;flex:1;height:28px;color:var(--ink);font-size:12.5px;padding:0}
.address input::placeholder{color:#7d828a}
.address-value{position:relative;display:flex;align-items:center;flex:1;min-width:45px;height:28px;overflow:hidden;white-space:pre}
.address-value>span{pointer-events:none}
.address-domain{color:var(--ink)}
.address-tail{color:var(--quiet)}
.address-http{color:#ef6262}
.address-value input{position:absolute;inset:0;width:100%;height:28px;color:transparent!important;caret-color:transparent!important}
.address:focus-within .address-value>span{visibility:hidden}
.address:focus-within .address-value input{color:var(--ink)!important;caret-color:var(--accent)!important}
.address input:focus-visible{outline:none}
.address .pin-current{width:24px;height:24px;color:#9da2aa}
.address .pin-current:not(:disabled):hover{background:#25282c;color:#d7dae0}
.address .pin-current .icon{width:14px;height:14px}
.chrome .profile-button{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:#25282d;border:1px solid #34373d;color:#cfd3d8;flex:none;overflow:hidden;font-size:11px;font-weight:600;padding:0}
.chrome .profile-button:hover{background:#2b2e34}
.profile-button img{width:100%;height:100%;object-fit:cover}
.tab-zone{display:flex;flex-direction:column;overflow:hidden;min-width:0;min-height:0;background:#191b1f;border-right:1px solid var(--line);padding:8px}
.rail-head{display:flex;justify-content:space-between;align-items:center;height:30px;color:#a1a7af;padding:0 1px 5px 8px;font-size:11.5px;font-weight:600}
.rail-head button,.new-top{width:24px;height:24px;padding:0;display:grid;place-items:center;color:#a7acb4}
.tabs{display:flex;flex-direction:column;gap:1px;min-height:0;min-width:0;overflow:auto}
.tab{position:relative;display:flex;align-items:center;min-width:0;border-radius:5px;height:32px;flex:none;color:#b6bac1;transition:color .1s}
.tab.active{background:#30343a;color:#f3f5f7}
.tab:hover:not(.active){background:#24272b}
.tab:hover:not(.active){color:#dfe2e5}
.tab-title{display:flex;flex:1;min-width:0;align-items:center;gap:7px;height:100%;text-align:left;padding:0 4px 0 8px;font-size:12.5px}
.tab-title>span:last-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tab-icon{width:16px;height:16px;flex:none;display:grid;place-items:center;color:#aeb4bd;font-size:9.5px;font-weight:600;background:#2a2e34;border-radius:3px}
.tab-icon .icon{width:12px;height:12px;stroke-width:1.5}
.tab-icon img{width:15px;height:15px;display:block;object-fit:contain;border-radius:4px}
.close{width:22px;height:22px;display:grid;place-items:center;color:#a0a5ad;margin-right:3px;padding:0;opacity:0;transition:opacity .1s,color .1s}
.close .icon{width:12px;height:12px}
.tab:hover .close,.tab.active .close,.close:focus-visible{opacity:1}
.close:hover{color:#f0f2f4}
.top .tab-zone{flex-direction:row;gap:4px;border-right:0;border-bottom:1px solid var(--line);padding:5px 6px;align-items:center;background:#191a1d}
.top .tabs{flex-direction:row;flex:0 1 auto}
.top .tab{width:clamp(112px,14vw,188px);height:28px}
.top .new-top{margin-top:0}
main{position:relative;min-height:0;min-width:0;overflow:auto;background:var(--bg)}
main.website{overflow:hidden}
.setup{min-height:100%;display:grid;place-items:center;padding:32px}
.setup-panel{width:min(100%,432px);background:#191b1e;border:1px solid var(--line);border-radius:7px;padding:28px}
.setup-brand{display:flex;align-items:center;gap:7px;color:#8f949c;font-size:12px;margin:0 0 18px}
.setup-brand img{width:19px;height:16px;color:var(--accent)}
.setup h1{font:600 22px/1.2 'Segoe UI Variable Display','Segoe UI',sans-serif;letter-spacing:-.015em;margin:0 0 7px}
.setup-copy{color:var(--muted);font-size:12.5px;margin:0 0 20px;max-width:38ch}
.layouts{display:flex;gap:6px;margin:0 0 22px}
.layouts button{flex:1;display:flex;flex-direction:column;align-items:center;gap:8px;border:1px solid var(--line);border-radius:5px;padding:10px 8px;background:#1e2024;color:#c4c8cf;font-size:12px;transition:border-color .12s,background-color .12s}
.layouts button:hover{background:#23252a}
.layouts button.chosen{border-color:#64798a;background:#252a2f;color:#e8ecef}
.diagram{display:block;width:34px;height:22px;border:1px solid currentColor;border-radius:2px;position:relative;color:#8e949c}
.diagram::after{content:"";position:absolute;inset:0 auto 0 8px;border-left:1px solid currentColor}
.diagram.top-art::after{inset:6px 0 auto;border-left:0;border-top:1px solid currentColor}
.setup-actions{display:flex;align-items:center;gap:10px}
.primary{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:30px;padding:0 12px;background:var(--accent);color:#12171c;border:1px solid transparent;border-radius:5px;font-weight:600;font-size:12.5px;transition:filter .12s}
.primary:hover{filter:brightness(1.06)}
.primary .icon{width:14px;height:14px}
.text-button{display:inline-flex;align-items:center;gap:6px;color:#a8adb5;padding:5px 7px;font-size:12.5px;transition:color .12s}
.text-button:hover{color:#e6e8eb}
.text-button .icon{width:14px;height:14px}
.home{display:grid;align-items:start;justify-items:center;min-height:100%;padding:clamp(72px,17vh,160px) 28px 40px}
.home-inner{width:min(100%,520px)}
.home-brand{display:flex;align-items:center;justify-content:center;gap:9px;margin:0 0 25px;color:#f3f6f8;font:600 25px/1 'Segoe UI Variable Display','Segoe UI',sans-serif;letter-spacing:-.035em}
.home-search{display:flex;align-items:center;height:44px;background:#1b1d21;border:1px solid #454a52;border-radius:7px;padding:0 5px 0 13px;transition:border-color .12s,background-color .12s}
.home-search:focus-within{border-color:#5a6a78}
.home-search>svg{opacity:.6;flex:none}
.home-search input{min-width:0;flex:1;background:none;border:0;outline:none;height:42px;font-size:13px;padding:0 10px}
.home-search input::placeholder{color:#8f949c}
.home-search input:focus-visible{outline:none}
.home-search button{width:30px;height:30px;border:0;border-radius:5px;display:grid;place-items:center;background:transparent;color:#a7adb5;transition:background-color .12s,color .12s}
.home-search button:hover{background:#2a2d32;color:#e6e8eb}
.quick-grid{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:18px}
.pin{position:relative;display:flex;min-width:0;width:76px}
.quick-add{flex:0 0 76px}
.pin-main,.quick-add{display:flex;flex-direction:column;align-items:center;gap:6px;width:100%;min-width:0;padding:8px 4px;border:0;background:transparent;border-radius:5px;color:#d9dce1;font-size:11px}
.pin-main b{display:grid;place-items:center;width:42px;height:42px;border-radius:7px;background:#25282e;border:1px solid #33373d;color:#dfe3e8;font-size:15px;font-weight:600;transition:background-color .12s,border-color .12s;overflow:hidden}
.pin-main b img{width:100%;height:100%;object-fit:cover;display:block}
.pin-main:hover b{background:#2c3036;border-color:#3d4249}
.pin-main span,.quick-add span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.remove-pin{position:absolute;top:2px;right:2px;width:18px;height:18px;display:grid;place-items:center;background:#202329;border:1px solid #3a3e45;border-radius:50%;color:#aeb3bb;opacity:0;padding:0;transition:opacity .1s,color .1s}
.remove-pin .icon{width:9px;height:9px}
.pin:hover .remove-pin,.pin:focus-within .remove-pin,.remove-pin:focus-visible{opacity:1}
.remove-pin:hover{color:#fff}
.sheet{width:min(460px,calc(100% - 40px));margin:clamp(40px,10vh,92px) auto}
.sheet h1{font:600 22px/1.2 'Segoe UI Variable Display','Segoe UI',sans-serif;letter-spacing:-.015em;margin:0 0 18px}
.sheet p{color:var(--muted);margin:0 0 14px}
.shortcut-sheet{background:#1b1d20;border:1px solid var(--line);border-radius:9px;padding:24px;margin:clamp(34px,8vh,76px) auto}
.sheet-head{display:flex;align-items:center;gap:4px;margin:0 0 7px}
.sheet-head .icon-button{width:26px;height:26px;display:grid;place-items:center;color:#cfd3d8;margin-left:-6px;padding:0}
.sheet-head .icon-button:hover{color:#f0f2f4}
.sheet-head h1{font-size:17px;font-weight:600;letter-spacing:-.01em;margin:0}
.shortcut-form{display:flex;flex-direction:column;gap:10px}
.shortcut-preview{display:flex;align-items:center;gap:11px;background:var(--control);border:1px solid var(--edge);border-radius:7px;padding:10px 11px;margin-bottom:2px}
.shortcut-icon{width:38px;height:38px;flex:none;display:grid;place-items:center;border-radius:50%;background:var(--raised);color:#e3e6ea;overflow:hidden}
.shortcut-icon img{width:100%;height:100%;object-fit:cover;display:block}
.shortcut-icon .icon{width:19px;height:19px}
.shortcut-text{display:grid;gap:1px;min-width:0;flex:1}
.shortcut-text strong{font-size:12.5px;font-weight:600;color:#eef0f2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.shortcut-text span{font-size:11.5px;color:#8f949c;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.select-icon{position:relative;display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px;border:1px solid #3a3e45;border-radius:6px;background:#26292e;color:#dfe2e6;font-size:12px;white-space:nowrap;cursor:pointer;transition:background-color .12s,border-color .12s}
.select-icon:hover{background:#2d3036;border-color:#454a52}
.select-icon .icon{width:14px;height:14px}
.select-icon input{position:absolute;inset:0;width:100%;opacity:0;cursor:pointer}
.select-icon:focus-within{outline:2px solid #7d9db8;outline-offset:1px}
.shortcut-input{width:100%;height:38px;background:var(--field);border:1px solid var(--edge);border-radius:7px;padding:0 12px;font-size:12.5px;color:#eef0f2}
.shortcut-input::placeholder{color:#8b9098}
.shortcut-input:focus{border-color:#4b5660;outline:none}
.create-button{width:100%;height:36px;margin-top:2px;border:1px solid #e9eaec;border-radius:7px;background:#ececee;color:#15171a;font-size:12.5px;font-weight:600;transition:background-color .12s}
.create-button:hover{background:#f6f6f7}
.notice{display:flex;align-items:center;justify-content:space-between;gap:12px;position:sticky;bottom:0;background:var(--panel);border-top:1px solid var(--edge);color:#e6e8eb;padding:6px 8px 6px 14px;font-size:12px;overflow-wrap:anywhere;z-index:3}
.notice .text-button{width:22px;height:22px;padding:0;justify-content:center;color:#aab0b8}
.notice .text-button:hover{color:#fff}
.home.scene{position:relative;isolation:isolate;background:#191b1e;color:#eef0f3;align-items:start}
.scene.plain{background:#131416}
.scene.fogline{background:#2a3b47 url('./courtyard.png') center/cover no-repeat}
.scene-background{position:absolute;z-index:-1;inset:0;pointer-events:none;background:rgba(10,12,15,.28)}
.scene-background::after{content:"";position:absolute;inset:0;background:rgba(11,13,16,.28)}
.scene-background img{width:100%;height:100%;object-fit:cover;display:block;opacity:1;filter:blur(var(--wallpaper-blur,0px));transform:scale(1.04)}
.scene.plain .scene-background{display:none}
.scene .home-options{position:absolute;top:10px;right:10px;width:26px;height:26px;border:0;border-radius:5px;background:rgba(18,20,24,.62);color:#c8cdd4;opacity:.75;display:grid;place-items:center;transition:opacity .12s,background-color .12s}
.scene .home-options:hover{opacity:1;background:rgba(30,33,38,.9)}
.scene .home-options .icon{width:14px;height:14px}
.scene .home-search{background:rgba(20,22,26,.94);border-color:rgba(255,255,255,.15)}
.scene .home-search:focus-within{border-color:rgba(255,255,255,.34)}
.scene .home-search input::placeholder{color:#b1b7bf}
.scene .quick-grid{margin-top:20px}
.scene .pin-main,.scene .quick-add{color:#e4e7eb}
.scene .pin-main b{background:rgba(24,27,32,.82);border-color:rgba(255,255,255,.09);color:#eff2f5}
.scene .pin-main:hover b{background:rgba(39,43,50,.9);border-color:rgba(255,255,255,.16)}
.scene .remove-pin{background:rgba(22,25,30,.94);border-color:rgba(255,255,255,.15)}
@media(max-width:680px){.browser{grid-template-columns:160px minmax(0,1fr)}.chrome{gap:4px;padding:0 6px}.navigation button{width:26px}.home{padding-left:18px;padding-right:18px}.setup-panel{padding:22px}.sheet{width:calc(100% - 30px)}}
@media (prefers-reduced-motion:reduce){:global(*){transition:none!important;animation:none!important;scroll-behavior:auto}}

/* Drift chrome: a single graphite frame around the active canvas. */
.browser{--frame:#202123;--canvas:#191a1c;--control:#292a2c;--raised:#343537;--edge:#303133;--quiet:#a5a7aa;--radius-control:8px;--radius-panel:13px;--bg:var(--canvas);--surface:var(--frame);--surface-2:var(--control);--line:var(--edge);--ink:#edeeef;--muted:var(--quiet);grid-template-columns:178px minmax(0,1fr);grid-template-rows:50px minmax(0,1fr);background:var(--frame)}
.browser.top{grid-template-rows:40px 42px minmax(0,1fr)}
.browser.compact{grid-template-rows:42px minmax(0,1fr)}
.browser.top.compact{grid-template-rows:36px 38px minmax(0,1fr)}
.browser.top .tab-zone{grid-row:1}
.browser.top .chrome{grid-row:2}
.browser.top.native-frame .caption-drag{flex:1}
.chrome{gap:9px;padding:0 12px 0 10px;background:var(--frame);border:0}
.chrome button,.tab-zone button,.text-button{border-radius:var(--radius-control)}
.chrome button:hover:not(:disabled),.rail-head button:hover,.new-top:hover{background:var(--raised)}
.navigation{gap:2px}
.navigation button{width:30px;height:30px}
.address{height:33px;gap:8px;background:var(--field);border:1px solid transparent;border-radius:9px;padding-left:10px}
.address:focus-within{border-color:transparent;background:var(--panel)}
.address input{font-size:13px}
.address input::placeholder{color:#a1a6ad}
.chrome .profile-button{border:0;background:var(--raised);width:28px;height:28px}
.chrome .profile-button:hover{background:#41454b}
.tab-zone,.top .tab-zone{background:var(--frame);border:0}
.tab-zone{padding:2px 8px 8px 9px}
.rail-head{height:34px;padding:0 2px 5px 8px;color:var(--quiet);font-size:12px}
.tabs{gap:3px}
.tab{height:34px;border-radius:8px;color:var(--quiet)}
.tab.active{background:var(--raised);color:var(--ink);box-shadow:none}
.tab:hover:not(.active){background:transparent;color:var(--ink)}
.tab-title{gap:8px;font-size:13px}
.tab-icon{border-radius:5px;background:var(--raised);color:#d5d7db}
.tab:not(.active) .tab-icon{background:transparent}
.close:hover{background:var(--raised)}
.top .tab-zone{gap:6px;padding:6px 10px 0}
.top .tab{height:30px}
main{background:var(--canvas);margin:0 8px 8px 0;border-radius:var(--radius-panel)}
.top main{margin-left:8px}
main.website{border-radius:0}
.home.scene{padding:clamp(84px,23vh,199px) 22px 32px;background-color:var(--canvas)}
.scene-background{background:rgb(10 14 18 / .36)}
.scene-background::after{display:none}
.home-inner{width:min(100%,510px)}
.home-brand{gap:10px;margin-bottom:20px;font-size:34px;font-weight:650;letter-spacing:-.035em}
.scene .home-search{height:46px;border-radius:12px;background:#202225;border-color:#3d4146;padding-left:15px}
.scene .home-search:focus-within{border-color:var(--accent)}
.scene .home-search button{border-radius:7px}
.scene .quick-grid{gap:7px;margin-top:17px}
.scene .pin-main b{width:40px;height:40px;border-radius:10px;background:#24272b;border-color:#43474b}
.scene .pin-main:hover b{background:#373a3f}
.scene .home-options{top:13px;right:13px;width:32px;height:32px;border-radius:8px;background:#24272b;color:var(--ink);opacity:1}
.scene .home-options:hover{background:#373a3f}
.scene .home-options .icon{width:17px;height:17px}
.setup{background:var(--canvas)}
.setup-panel{width:min(100%,420px);background:transparent;border:0;padding:12px 0}
.setup-brand{margin:0 0 20px;color:var(--ink);font-size:15px;font-weight:600}
.setup h1{font-size:30px;letter-spacing:-.03em;margin-bottom:8px}
.setup-copy{font-size:13px;margin-bottom:22px}
.layouts{gap:10px}
.layouts button{align-items:flex-start;gap:11px;padding:12px;background:var(--control);border:0;border-radius:10px;font-size:13px}
.layouts button.chosen{background:var(--raised);color:var(--ink)}
.layouts button.chosen .diagram{color:var(--accent)}
.diagram{width:42px;height:28px;border-radius:4px}
.setup-actions,.shortcut-form{gap:12px}
.primary,.create-button{height:34px;border:0;border-radius:8px;background:var(--accent);color:#14181b}
.create-button:hover{background:var(--accent);filter:brightness(1.06)}
.shortcut-sheet{max-width:390px;border-radius:14px;border:0;background:#222427;padding:22px 24px 24px}
.shortcut-sheet .sheet-head{gap:8px;margin-bottom:16px}
.sheet-head h1{font-size:21px;letter-spacing:-.02em}
.sheet-head .icon-button{border:0;background:transparent;border-radius:8px}
.sheet-head .icon-button:hover{background:var(--raised)}
.shortcut-preview{border:0;border-radius:9px;background:var(--control)}
.shortcut-icon{border-radius:8px;background:var(--raised)}
.shortcut-text span{color:var(--quiet)}
.shortcut-form label.shortcut-field{display:grid;gap:4px;color:var(--quiet);font-size:12px}
.shortcut-input{height:34px;border-radius:8px;background:var(--field);border-color:var(--edge)}
.shortcut-input:focus{border-color:var(--accent)}
.select-icon{border-radius:7px;background:var(--raised);border-color:transparent}
.create-button{width:auto;min-width:88px;align-self:flex-end;padding:0 14px}
.notice{background:var(--control);border-color:var(--edge)}
@media(max-width:820px){.browser:not(.top){grid-template-columns:150px minmax(0,1fr)}}

.navigation button{color:#bdc1c6}
.home-inner{width:min(100%,450px)}
.scene .home-search{height:42px;border-radius:10px;background:#191b1e;border:1px solid #46494e;padding:0 6px 0 13px}
.scene .home-search:focus-within{border-color:#878b90}
.scene .home-search>svg{opacity:.8;color:#c5c7ca}
.scene .home-search input{height:38px;padding:0 9px}
.scene .home-search button{width:27px;height:27px;color:#afb3b8;visibility:hidden}
.scene .home-search:focus-within button,.scene .home-search button.show-go{visibility:visible}
.scene .quick-grid{margin-top:19px;gap:5px}
.scene .pin,.scene .quick-add{width:70px;flex-basis:70px}
.scene .pin-main,.scene .quick-add{gap:5px;padding-top:7px;padding-bottom:7px;font-weight:500}
.scene .pin-main b{width:38px;height:38px;border-radius:9px}
.scene .pin-main b{background:#292b2e;border-color:#42454a;color:#f1f2f3;font-weight:500}
.scene .pin-main:hover b{background:#35383c;border-color:#696c71}
.scene .remove-pin{top:2px;right:8px;width:21px;height:21px;background:#242629;border:1px solid #565960;color:#d7dade;pointer-events:none}
.scene .pin:hover .remove-pin,.scene .pin:focus-within .remove-pin{pointer-events:auto}
.scene .remove-pin:hover{background:#37393d;border-color:#75787d;color:#fff}
.scene .remove-pin .icon{width:11px;height:11px}

/* In-window sheets leave the active website alive and visible. */
.main-overlay{position:absolute;z-index:4;inset:0;display:grid;place-items:center;pointer-events:none}
.shortcut-overlay{background:rgb(11 13 15 / .50);pointer-events:auto}
.shortcut-overlay .shortcut-sheet{pointer-events:auto;margin:0;max-height:calc(100% - 26px);overflow:auto;box-shadow:0 12px 34px rgb(0 0 0 / .32)}
.settings-overlay{justify-items:end;align-items:stretch}
.settings-sheet{width:min(680px,72%);min-width:min(420px,100%);height:100%;overflow:auto;pointer-events:auto;background:var(--canvas);border-left:1px solid var(--edge);border-radius:12px 0 0 12px;box-shadow:-8px 0 25px rgb(0 0 0 / .18)}
.settings-sheet :global(.image-actions){flex-wrap:wrap;justify-content:flex-end}
main.website .settings-sheet{border-radius:0 0 10px 0}
main>.notice{z-index:5}


.browser{--drift-ease:cubic-bezier(.2,.8,.2,1)}
.settings-overlay{justify-items:center;align-items:center}
.settings-sheet,main.website .settings-sheet{
 width:min(640px,calc(100% - 30px));min-width:0;height:min(520px,calc(100% - 28px));
 border:1px solid #44474d;border-radius:14px;box-shadow:0 15px 44px rgb(0 0 0/.30);
 overflow:auto
}
main.website .settings-sheet{box-shadow:none}
.settings-sheet :global(.preferences){min-height:100%}
.settings-overlay:not(.over-site){background:rgb(10 12 14/.36)}
.tab{border-radius:9px;transition:background-color 155ms var(--drift-ease),color 130ms ease-out;animation:drift-tab-in 175ms var(--drift-ease) both}
.tab.active{background:var(--raised);color:var(--ink);box-shadow:none}
.tab.active .tab-icon{background:transparent;color:var(--accent)}
.chrome button,.rail-head button,.new-top{transition:background-color 130ms ease-out,color 130ms ease-out,transform 150ms var(--drift-ease)}
.chrome button:not(:disabled):active,.new-top:active,.rail-head button:active{transform:scale(.94)}
.home-inner,.setup-panel{animation:drift-reveal 200ms var(--drift-ease) both}
.scene .pin-main b{transition:background-color 140ms ease-out,border-color 140ms ease-out,transform 160ms var(--drift-ease)}
.scene .pin-main:active b{transform:scale(.93)}
.notice{animation:drift-reveal 170ms var(--drift-ease) both}
@keyframes drift-tab-in{from{opacity:.45;transform:translateY(3px)}to{opacity:1;transform:none}}
@keyframes drift-reveal{from{opacity:.65;transform:translateY(3px)}to{opacity:1;transform:none}}


/* Minimal toolbar: live navigation lives with the tabs; the address field is on demand. */
.browser.minimal:not(.address-open){grid-template-rows:minmax(0,1fr)}
.browser.minimal.top:not(.address-open){grid-template-rows:40px minmax(0,1fr)}
.browser.minimal.top.compact:not(.address-open){grid-template-rows:36px minmax(0,1fr)}
.browser.minimal .chrome{animation:drift-reveal 165ms var(--drift-ease) both}
.browser.minimal:not(.top) main,.browser.minimal:not(.top) .tab-zone{margin-top:8px}
.browser.minimal:not(.top).address-open main,.browser.minimal:not(.top).address-open .tab-zone{margin-top:0}
.compact-actions{display:flex;align-items:center;gap:3px;flex:none}
.compact-actions .navigation button,.compact-address{height:28px;width:27px;display:grid;place-items:center;padding:0}
.compact-actions button:hover:not(:disabled){background:var(--raised)}
.compact-address{color:var(--quiet)}
.browser.minimal .rail-head{gap:4px;padding-left:6px;margin:3px 0 1px}
.browser.minimal .rail-head span:not(.mini-profile-label){flex:1}
.tab-zone .profile-button{width:26px;height:26px;flex:none;border-radius:50%;display:grid;place-items:center;background:var(--raised);color:var(--ink);padding:0;overflow:hidden;font-size:11px;font-weight:600}
.tab-zone .profile-button:hover{background:#41454b}
.browser.minimal.top .tab-zone{padding-top:3px}
.browser.minimal.top .tab-zone .profile-button{margin-left:auto}

.settings-sheet,main.website .settings-sheet{overflow:hidden}
.settings-sheet :global(.preferences){height:100%;min-height:0;grid-template-rows:minmax(0,1fr)}
.settings-sheet :global(.pref-body){min-height:0;overscroll-behavior:contain}


/* Keep the new-tab controls centered inside the inset wallpaper. */
main:has(.home.scene){margin-right:8px;margin-bottom:8px;border-radius:var(--radius-panel)}
.tab.active{box-shadow:none}
.home.scene{align-content:center;align-items:center;padding:28px 20px 46px}
.home-inner{width:min(100%,410px)}
.home-brand{margin-bottom:17px;font-size:31px}
.scene .home-search{
 height:43px;border:0;border-radius:14px;
 background:#212327;padding:0 7px 0 14px;
}
.scene .home-search:focus-within{background:#2b2e32;box-shadow:none}
.scene .home-search input{height:39px;font-size:13px}
.scene .home-search input::placeholder{color:#c3c5c8}
.scene .quick-grid{gap:6px;margin-top:15px}
.scene .pin,.scene .quick-add{width:auto;flex-basis:auto}
.scene .pin{max-width:158px;border-radius:8px;background:#222428}
.scene .pin-main,.scene .quick-add{
 flex-direction:row;align-items:center;justify-content:flex-start;gap:7px;
 height:33px;padding:0 9px;border-radius:8px;font-size:12px;color:#eceef0
}
.scene .quick-add{background:#222428}
.scene .pin-main:hover,.scene .quick-add:hover{background:#313438}
.scene .pin-main b{
 width:20px;height:20px;border:0;border-radius:5px;background:#393c41;
 color:#f1f2f3;font-size:11px;flex:none
}
.scene .pin-main:hover b{background:#393c41}
.scene .remove-pin{
 top:6px;right:6px;width:21px;height:21px;border:0;border-radius:5px;background:transparent;color:#c1c4c8
}
.scene .remove-pin:hover{background:#4a4d52;color:#f5f5f6}

.setup-brand img{object-fit:contain;aspect-ratio:1;height:auto;display:block}

.profile-actions{display:flex;align-items:center;gap:5px;flex:none}
.browser.minimal.top .tab-zone .profile-actions{margin-left:auto}
.downloads-button{width:28px;height:28px;display:grid;place-items:center;padding:0;border-radius:7px;color:var(--quiet);flex:none}
.downloads-button:hover,.downloads-button[aria-expanded=true]{background:var(--raised);color:var(--ink)}
.downloads-sheet{position:fixed;z-index:13;width:min(324px,calc(100vw - 24px));max-height:var(--available,70vh);background:var(--frame);color:var(--ink);border:1px solid var(--edge);border-radius:13px;overflow:auto}
.downloads-sheet:focus,.settings-sheet:focus,.tab-menu:focus{outline:none}
.downloads-button:focus,.tab-menu button:focus,.split-divider:focus{outline:none}
.downloads-button:focus-visible{box-shadow:inset 0 0 0 1px #777f89}
.split-divider:focus-visible::after{background:#aab0b7}
.tab.sleeping .tab-title{color:var(--quiet)}
.sleep-empty{height:100%;display:grid;align-content:center;justify-items:center;gap:8px}
.sleep-empty h1{font-size:17px;margin:0;font-weight:600}
.split-divider{position:absolute;top:0;bottom:0;width:16px;transform:translateX(-50%);z-index:3;cursor:col-resize;touch-action:none;border:0;background:var(--canvas);padding:0;display:grid;place-items:center}
.split-divider::after{content:'';display:block;height:32px;width:3px;border-radius:2px;background:var(--raised)}
.split-divider:hover::after,.split-divider:focus-visible::after{background:var(--quiet)}
.tab-menu{position:fixed;z-index:12;width:220px;display:grid;gap:2px;padding:6px;border-radius:var(--radius-panel,14px);background:var(--panel);border:1px solid var(--edge)}
.tab-menu button{appearance:none;display:flex;align-items:center;gap:9px;text-align:left;width:100%;min-height:35px;padding:7px 10px;border:0;border-radius:6px;outline:none;box-shadow:none;background:transparent;color:var(--ink);font-size:12px}
.tab-menu button .icon{width:15px;height:15px;flex:none;color:var(--quiet)}
.tab-menu button:not(:disabled):hover{background:var(--raised)}
.tab-menu button:focus-visible{background:var(--raised);color:var(--ink);outline:none;box-shadow:none}
@media(forced-colors:active){.tab-menu button:focus-visible{outline:1px solid Highlight;outline-offset:-2px}}
.tab-menu button:disabled{opacity:.5}

/* Windows caption controls share the existing browser chrome. */
.caption-buttons{display:flex;align-items:center;gap:2px;flex:none}
.caption-buttons button,.side-caption .caption-buttons button{appearance:none;width:35px;height:28px;display:grid;place-items:center;padding:0;border:0;border-radius:6px;color:var(--quiet);background:transparent}
.caption-buttons button svg{width:12px;height:12px;fill:none;stroke:currentColor;stroke-width:1.2;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.caption-buttons button:hover,.side-caption .caption-buttons button:hover{background:var(--raised);color:var(--ink)}
.caption-buttons .caption-close:hover,.side-caption .caption-close:hover{background:#a62e39;color:#fff}
.caption-buttons button:focus-visible{outline:1px solid currentColor;outline-offset:-2px}
.caption-drag{min-width:24px;align-self:stretch;flex:none;user-select:none}
.browser.minimal.top .tab-zone .profile-actions{margin-left:0}
.browser:not(.native-frame).minimal.top .tab-zone .profile-actions,.browser.minimal.top.address-open .tab-zone .profile-actions{margin-left:auto}
.browser.minimal.top .tab-zone .caption-drag,.side-caption .caption-drag{flex:1}
.side-caption{position:absolute;z-index:2;top:7px;left:178px;right:10px;height:31px;display:flex;align-items:center}
.browser.native-frame.minimal:not(.top):not(.address-open) main{margin-top:31px}
.wallpaper-actions{position:absolute;inset:13px 13px auto auto;z-index:1;display:grid;gap:6px}
.wallpaper-actions button,.scene .wallpaper-actions .home-options{position:static;width:32px;height:32px;display:grid;place-items:center;padding:0;border:0;border-radius:8px;background:#24272b;color:var(--ink)}
.wallpaper-actions .profile-button{border-radius:50%}
.scene .wallpaper-actions .home-options:hover,.wallpaper-actions button:hover{background:#373a3f}
.wallpaper-actions .profile-button,.side-caption .profile-button{border-radius:50%;display:grid;place-items:center;overflow:hidden;font-size:11px;font-weight:600}
.wallpaper-actions button:hover,.wallpaper-actions .downloads-button[aria-expanded=true]{background:#35383d;color:#fff}
.side-caption .profile-actions{margin-right:9px}
.side-caption .profile-button{width:26px;height:26px;padding:0;border:0;background:var(--raised);color:var(--ink)}
.side-caption .profile-button:hover{background:#41454b}
/* Shared chrome finishes. Geometry and native hit areas stay unchanged. */
.browser{
 --control:#282a2e;--raised:#34373b;--edge:#3a3d42;
 --hover:#292c30;--panel:#222427;--ui-motion:130ms ease-out;
}
.chrome{gap:8px}
.navigation{gap:1px}
.navigation .icon,.compact-address .icon{width:15px;height:15px}
.address{gap:7px;border-radius:8px;padding-inline-start:10px}
.address:hover:not(:focus-within){background:color-mix(in srgb,var(--field) 65%,var(--control))}
.address:has(input:focus-visible){background:var(--control)}
.address input,.scene .home-search input{caret-color:var(--accent)}
.tab{height:32px;border-radius:7px;animation:none}
.top .tab{width:clamp(112px,13.5vw,180px);height:28px}
.tab.active{background:var(--raised);box-shadow:none}
.tab:hover:not(.active){background:var(--hover);color:var(--ink)}
.tab-title{gap:7px;padding-inline-start:8px;font-size:12.5px}
.tab.active .tab-title{font-weight:600}
.tab-title:focus-visible,.close:focus-visible{outline-offset:-2px}
.tab-icon{width:15px;height:15px}
.close{margin-right:4px}
.chrome button:not(:disabled):active,.new-top:active,.rail-head button:active{transform:none}
.profile-actions{gap:5px}
.chrome .profile-button,.tab-zone .profile-button,.side-caption .profile-button{width:28px;height:28px;border:0;background:var(--control);color:var(--ink)}
.profile-actions .downloads-button{background:transparent;color:#c3c7cc}
.browser .profile-actions :is(.downloads-button,.profile-button):hover,.browser .profile-actions .downloads-button[aria-expanded=true]{background:var(--raised);color:var(--ink)}
.scene-background{background:none}
.scene-background::after{display:block;background:rgb(10 14 18 / .28)}
.home-brand{font-size:27px;line-height:1.15;font-weight:600;letter-spacing:-.025em;text-shadow:0 1px 4px rgb(0 0 0 / .65)}
.scene .home-search{height:44px;padding-inline:13px 7px;border-radius:12px;background:var(--panel);transition:background-color var(--ui-motion)}
.scene .home-search:hover{background:var(--hover)}
.scene .home-search:focus-within{background:var(--raised)}
.scene .home-search input{height:100%;padding-inline:10px 5px;font-size:13.5px;letter-spacing:0}
.scene .home-search input::placeholder{color:#bdc2c8}
.scene .home-search>svg{opacity:1;color:#aeb5be}
.scene .quick-grid{gap:5px;margin-top:12px;align-items:center}
.scene .pin{background:transparent}
.scene .pin-main,.scene .quick-add{height:31px;border-radius:7px;gap:6px;background:var(--control);transition:background-color var(--ui-motion),color var(--ui-motion)}
.scene .pin-main{padding-inline:6px}
.scene .pin-main:hover,.scene .quick-add:hover{background:var(--raised)}
.scene .pin-main b,.scene .pin-main:hover b{width:18px;height:18px;border-radius:4px;background:var(--raised)}
.scene .pin-main b img{grid-area:1/1;z-index:1}
.scene .pin-main b .pin-fallback{grid-area:1/1;display:grid;place-items:center;max-width:none;z-index:0}
.scene .pin-main:active b{transform:none}
.scene .quick-add{padding-inline:8px;width:auto;justify-content:center}
.scene .quick-add.inline-add{width:31px;padding:0}
.scene .quick-add .icon,.scene .remove-pin .icon{width:13px;height:13px}
.scene .remove-pin{top:50%;left:6px;right:auto;width:18px;height:18px;transform:translateY(-50%);border:0;border-radius:4px;background:#a62e39;color:#fff;opacity:0;pointer-events:none;transition:opacity 120ms ease-out,background-color var(--ui-motion),color var(--ui-motion)}
.scene .remove-pin:hover{background:#c43b46;color:#fff}
.scene .pin-main b img,.scene .pin-main b .pin-fallback{transition:opacity 120ms ease-out}
.scene .pin.remove-visible .pin-main b img,.scene .pin.remove-visible .pin-main b .pin-fallback{opacity:0}
.scene .pin.remove-visible .remove-pin{opacity:1;pointer-events:auto}
.scene .pin:focus-within .pin-main b img,.scene .pin:focus-within .pin-main b .pin-fallback{opacity:0}
.scene .pin:focus-within .remove-pin,.scene .remove-pin:focus-visible{opacity:1;pointer-events:auto}
.scene .pin-fallback{transition:opacity 120ms ease-out}
.scene .pin-main b img:not([style*="display: none"])+.pin-fallback{opacity:0}
.scene .home-options,.scene .wallpaper-actions button,.scene .wallpaper-actions .home-options{background:var(--control);color:#dce0e4;transition:background-color var(--ui-motion),color var(--ui-motion)}
.scene .home-options:hover,.scene .wallpaper-actions button:hover,.scene .wallpaper-actions .downloads-button[aria-expanded=true]{background:var(--raised);color:var(--ink)}
.scene .home-options .icon,.scene .wallpaper-actions .icon{width:16px;height:16px}
.settings-sheet,main.website .settings-sheet{border-color:var(--edge);box-shadow:none;border-radius:12px}
.sheet-head h1,.setup h1{font-size:21px;letter-spacing:-.02em}
.shortcut-sheet,.downloads-sheet,.tab-menu{background:var(--panel);border:1px solid var(--edge)}
.shortcut-overlay .shortcut-sheet{box-shadow:none;border-radius:12px}
.shortcut-preview{padding:5px 0;background:transparent;margin-bottom:2px}
.select-icon{background:var(--control)}
.select-icon:focus-within,.shortcut-input:focus-visible{outline:1px solid var(--accent);outline-offset:2px}
.downloads-sheet{border-radius:10px}
.tab-menu button{min-height:32px;transition:background-color var(--ui-motion),color var(--ui-motion)}
.split-divider::after{transition:background-color var(--ui-motion)}
@media(max-width:680px){.chrome{gap:4px;padding-inline:6px}.navigation button{width:26px}}
@media(forced-colors:active){.address:focus-within,.scene .home-search:focus-within{outline:1px solid Highlight}}

.shortcut-overlay .qr-sheet{max-width:690px;width:min(690px,calc(100% - 24px));padding:0;overscroll-behavior:contain}
.capture-message{padding:10px 18px 0;margin:0;font-size:12px}
.zoom-controls{display:flex;align-items:center;gap:4px;margin:3px 2px 0;padding-top:5px;border-top:1px solid var(--edge);color:var(--muted);font-size:12px}
.zoom-controls span{margin-inline:6px auto}
.tab-menu .zoom-controls button{width:auto;min-width:27px;min-height:27px;padding:0 5px;justify-content:center;font-variant-numeric:tabular-nums}
.zoom-note{position:fixed;z-index:14;right:12px;bottom:12px;background:var(--panel);color:var(--ink);border:1px solid var(--edge);border-radius:7px;padding:6px 9px;font-size:12px;pointer-events:none;font-variant-numeric:tabular-nums}

/* Shared visual rules: controls, icon legibility, and a compact radius scale. */
.browser{
 --radius-control:8px;--radius-card:12px;--radius-panel:14px;
 --icon-size:19px;--control-height:34px;
 --sheet:#141414;--card:#0c0c0c;--field:#17191b;--menu:#1f1f1f;--tooltip:#38393c;
}
.icon{width:var(--icon-size);height:var(--icon-size);stroke-width:1.8}
.navigation button,.compact-actions button,.rail-head button,.new-top{min-width:34px;min-height:34px}
.downloads-button{min-width:28px;min-height:28px}
.navigation button{width:34px;height:34px}
.browser.top .chrome .navigation button,.browser.top .chrome :global(.compact-address),.browser.top .new-top{width:28px;height:28px;min-width:28px;min-height:28px}
.tab-icon{width:19px;height:19px;border-radius:6px;font-size:11px}
.tab-icon .icon{width:16px;height:16px}
.browser.top .tabs .tab:first-child .tab-title{padding-inline-start:4px}
.tab-icon{position:relative;overflow:visible}
.tab-icon img{width:100%;height:100%;object-fit:cover;border-radius:inherit}
.tab-icon.loading img{filter:grayscale(1);opacity:.48}
.tab-icon.loading::after{content:"";position:absolute;inset:-2px;border:1.25px solid transparent;border-top-color:var(--quiet);border-right-color:color-mix(in srgb,var(--quiet) 38%,transparent);border-radius:50%;animation:tab-icon-spin .8s linear infinite}
.tab-title{position:relative;z-index:1}
.tab.loading::before{content:"";position:absolute;z-index:0;inset:0 auto 0 0;width:var(--load-progress);background:color-mix(in srgb,var(--accent) 15%,transparent);border-radius:inherit;transition:width 70ms linear}
.tab:not(.loading)::before{content:"";position:absolute;z-index:0;inset:0 auto 0 0;width:var(--load-progress);background:color-mix(in srgb,var(--accent) 15%,transparent);border-radius:inherit;animation:tab-load-fade 260ms ease-out forwards}
@keyframes tab-icon-spin{to{transform:rotate(360deg)}}
@keyframes tab-load-fade{to{opacity:0}}
@media(prefers-reduced-motion:reduce){.tab-icon.loading::after{animation-duration:2.4s}.tab.loading::before{transition:none}}
.close .icon{width:15px;height:15px}
.setup-panel,.shortcut-sheet,.settings-sheet,.downloads-sheet,.tab-menu{border-radius:var(--radius-panel)}
.shortcut-preview{border-radius:var(--radius-card)}
.primary,.create-button,.select-icon,.shortcut-input{border-radius:var(--radius-control)}
.tab-menu button,.home-options,.caption-buttons button{border-radius:var(--radius-control)}
.browser[data-image-colors=true]{
 --accent:var(--image-accent);
 --frame:color-mix(in srgb,var(--image-accent) 14%,#202123);
 --canvas:color-mix(in srgb,var(--image-accent) 10%,#191a1c);
 --control:color-mix(in srgb,var(--image-accent) 16%,#292a2c);
 --raised:color-mix(in srgb,var(--image-accent) 22%,#343537);
 --panel:color-mix(in srgb,var(--image-accent) 14%,#222427);
 --edge:color-mix(in srgb,var(--image-accent) 20%,#303133);
 --hover:color-mix(in srgb,var(--image-accent) 16%,#292c30);
 --sheet:color-mix(in srgb,var(--image-accent) 16%,#141414);
 --card:color-mix(in srgb,var(--image-accent) 11%,#0c0c0c);
 --field:color-mix(in srgb,var(--image-accent) 14%,#17191b);
 --menu:color-mix(in srgb,var(--image-accent) 16%,#1f1f1f);
 --tooltip:color-mix(in srgb,var(--image-accent) 18%,#38393c);
}
.settings-overlay{position:fixed;inset:0;z-index:20;align-items:center;justify-items:center;background:rgb(10 12 14/.48);backdrop-filter:blur(8px) grayscale(1) brightness(.68)}
.pin-overlay{position:fixed;inset:0;z-index:20;align-items:center;justify-items:center;background:rgb(10 12 14/.48);backdrop-filter:blur(8px) grayscale(1) brightness(.68)}
.pin-overlay .shortcut-sheet{width:min(420px,calc(100% - 28px));max-width:420px;padding:22px 22px 20px;border:0;border-radius:16px;background:var(--sheet);box-shadow:none}
.pin-overlay .shortcut-sheet .sheet-head{gap:9px;margin-bottom:16px}
.pin-overlay .shortcut-sheet .sheet-head h1{font-size:19px}
.pin-overlay .shortcut-preview{gap:12px;padding:4px 0 10px;background:transparent}
.pin-overlay .shortcut-icon{width:38px;height:38px;border-radius:10px;background:var(--control);color:var(--ink)}
.pin-overlay .shortcut-text strong{color:var(--ink);font-size:13px}
.pin-overlay .shortcut-text span{color:var(--quiet)}
.pin-overlay .select-icon{height:34px;padding-inline:10px;border:0;border-radius:8px;background:var(--control);color:var(--ink)}
.pin-overlay .select-icon:hover{background:var(--raised)}
.pin-overlay .shortcut-form label.shortcut-field{gap:6px;color:var(--quiet);font-size:12px}
.pin-overlay .shortcut-input{height:36px;border:0;border-radius:8px;background:var(--control);color:var(--ink)}
.pin-overlay .shortcut-input:focus{outline:2px solid var(--accent);outline-offset:1px}
.pin-overlay .create-button{height:34px;border-radius:8px}
.settings-overlay .settings-sheet,main.website .settings-sheet{
 width:min(640px,94%);max-width:640px;min-width:min(420px,100%);height:min(540px,90%);min-height:0;
 display:block;overflow:hidden;padding:8px;border:0;border-radius:16px;background:var(--sheet);box-shadow:none
}
.settings-overlay .settings-sheet :global(.preferences){width:100%;height:100%;min-height:0;grid-template-columns:176px minmax(0,1fr);grid-template-rows:minmax(0,1fr);gap:4px;padding:0;background:transparent}
.settings-overlay .settings-sheet :global(.pref-nav){height:100%;padding:6px 0;background:transparent}
.settings-overlay .settings-sheet :global(.pref-body){width:100%;height:100%;min-height:0;margin:0;padding:22px 28px 30px;border-radius:12px;background:var(--card)}
@media(max-width:740px){.settings-overlay .settings-sheet :global(.preferences){grid-template-columns:188px minmax(0,1fr)}}
@media(max-width:580px){.settings-overlay .settings-sheet{width:calc(100% - 24px);height:calc(100% - 24px);padding:6px}.settings-overlay .settings-sheet :global(.preferences){grid-template-columns:52px minmax(0,1fr)}.settings-overlay .settings-sheet :global(.pref-body){padding:18px 14px}}
</style>
