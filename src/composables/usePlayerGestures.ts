import { ref, onBeforeUnmount, onMounted } from 'vue';

export interface PlayerGestureSettings {
  mouse: boolean;
  touch: boolean;
  singleTap: 'controls' | 'play' | 'none';
  doubleTap: 'zones' | 'fullscreen' | 'play' | 'none';
  skipSeconds: number;
  holdSpeed: number;
  seekSensitivity: number;
  brightnessSensitivity: number;
  volumeSensitivity: number;
  rememberBrightness: boolean;
  brightness: number;
  hints: boolean;
}
export const defaultPlayerGestures = (): PlayerGestureSettings => ({
  mouse: true, touch: true, singleTap: 'controls', doubleTap: 'zones',
  skipSeconds: 10, holdSpeed: 2, seekSensitivity: 1,
  brightnessSensitivity: 1, volumeSensitivity: 1,
  rememberBrightness: true, brightness: 1, hints: true,
});
export type GestureHint = 'play' | 'pause' | 'forward' | 'backward' | 'volume' | 'mute' | 'speed' | 'brightness' | 'seek';
interface GestureBindings {
  settings: () => PlayerGestureSettings;
  bounds: () => DOMRect | undefined;
  ready: () => boolean;
  time: () => number;
  duration: () => number;
  volume: () => number;
  brightness: () => number;
  rate: () => number;
  playing: () => boolean;
  setVolume: (value: number) => void;
  setBrightness: (value: number) => void;
  setRate: (value: number) => void;
  seek: (time: number) => void;
  togglePlay: () => void;
  toggleControls: () => void;
  fullscreen: () => void;
  hint: (kind: GestureHint, value?: string | number) => void;
}
type Mode = 'pending' | 'seek' | 'brightness' | 'volume' | 'speed' | 'ignored';
type Gesture = {
  id: number; target: HTMLElement; x: number; y: number; width: number; height: number;
  zone: 'left' | 'middle' | 'right'; mode: Mode; enabled: boolean;
  time: number; volume: number; brightness: number; rate: number;
  pointerType: string;
};
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min,n));
const formatTime = (seconds: number) => {
  const n = Math.max(0, Math.floor(seconds));
  return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':');
};

export function usePlayerGestures(b: GestureBindings) {
  const active = ref(false);
  const previewTime = ref<number | null>(null);
  let gesture: Gesture | null = null;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let tapTimer: ReturnType<typeof setTimeout> | undefined;
  let tap: {x:number;y:number;zone:Gesture['zone'];enabled:boolean;pointerType:string} | null = null;
  const hint = (kind: GestureHint, value?: string | number) => {
    if (b.settings().hints) b.hint(kind,value);
  };
  const clearHold = () => { clearTimeout(holdTimer); holdTimer = undefined; };
  const clearTap = () => { clearTimeout(tapTimer); tapTimer = undefined; tap = null; };
  const enabled = (type:string) => type === 'mouse' ? b.settings().mouse : b.settings().touch;
  function single(enabled: boolean) {
    const action = enabled ? b.settings().singleTap : 'play';
    if (action === 'controls') b.toggleControls();
    if (action === 'play') b.togglePlay();
  }
  function double(zone: Gesture['zone'], enabled: boolean) {
    const action = enabled ? b.settings().doubleTap : 'fullscreen';
    if (action === 'fullscreen') b.fullscreen();
    if (action === 'play') b.togglePlay();
    if (action === 'zones') {
      if (zone === 'middle') b.togglePlay();
      else {
        const delta = b.settings().skipSeconds * (zone==='left'?-1:1);
        if (!Number.isFinite(b.duration()) || b.duration()<=0) return;
        const before = b.time();
        const target = clamp(before+delta,0,b.duration());
        b.seek(target);
        hint(delta<0?'backward':'forward',Math.round(Math.abs(target-before)));
      }
    }
  }
  function queueTap(g: Gesture, event:PointerEvent) {
    const prev = tap;
    if (prev && prev.zone===g.zone && prev.pointerType===g.pointerType && prev.enabled===g.enabled &&
      Math.hypot(event.clientX-prev.x,event.clientY-prev.y)<=36) {
      clearTap();
      double(g.zone,g.enabled);
      return;
    }
    if (prev) single(prev.enabled);
    clearTap();
    tap = {x:event.clientX,y:event.clientY,zone:g.zone,enabled:g.enabled,pointerType:g.pointerType};
    tapTimer = setTimeout(()=>{ const pending=tap; clearTap(); if(pending && b.ready()) single(pending.enabled); },280);
  }
  function down(event: PointerEvent) {
    if (gesture && event.pointerId !== gesture.id) { cancel(); return; }
    if (!event.isPrimary || event.button !== 0 || !b.ready() || gesture) return;
    const rect=b.bounds();
    if (!rect || rect.width<=0 || rect.height<=0) return;
    const fraction=(event.clientX-rect.left)/rect.width;
    const g:Gesture = {id:event.pointerId,target:event.currentTarget as HTMLElement,x:event.clientX,y:event.clientY,
      width:rect.width,height:rect.height,zone:fraction<1/3?'left':fraction>2/3?'right':'middle',
      mode:'pending',enabled:enabled(event.pointerType),time:b.time(),volume:b.volume(),
      brightness:b.brightness(),rate:b.rate(),pointerType:event.pointerType};
    gesture=g;
    active.value=true;
    try { g.target.setPointerCapture(g.id); } catch { /* global pointer release still clears state */ }
    if (g.enabled && b.playing() && b.settings().holdSpeed>0) {
      holdTimer=setTimeout(()=>{
        if(gesture!==g || g.mode!=='pending' || !b.playing()) return;
        clearTap();
        g.mode='speed';
        g.rate=b.rate();
        b.setRate(b.settings().holdSpeed);
        hint('speed',b.settings().holdSpeed);
      },450);
    }
  }
  function move(event:PointerEvent) {
    const g=gesture;
    if(!g || g.id!==event.pointerId) return;
    if(event.pointerType==='mouse' && !(event.buttons&1)) {cancel();return;}
    const dx=event.clientX-g.x, dy=event.clientY-g.y;
    if(g.mode==='pending' && Math.hypot(dx,dy)>=10) {
      clearHold(); clearTap();
      g.mode=!g.enabled?'ignored':Math.abs(dx)>=Math.abs(dy)?'seek':g.zone==='left'?'brightness':g.zone==='right'?'volume':'ignored';
    }
    if(g.mode==='pending' || g.mode==='ignored' || g.mode==='speed') return;
    if(event.cancelable) event.preventDefault();
    const s=b.settings();
    if(g.mode==='seek') {
      const duration=b.duration();
      if(!Number.isFinite(duration)||duration<=0) return;
      const span=Math.min(duration,300)*s.seekSensitivity;
      const target=clamp(g.time+dx/g.width*span,0,duration);
      previewTime.value=target;
      const delta=Math.round(target-g.time);
      hint('seek',formatTime(target)+'  '+(delta>=0?'+':'')+delta+'s');
    } else if(g.mode==='volume') {
      const value=Math.round(clamp(g.volume-dy/g.height*100*s.volumeSensitivity,0,100));
      b.setVolume(value); hint(value===0?'mute':'volume',value);
    } else {
      const value=Math.round(clamp(g.brightness-dy/g.height*s.brightnessSensitivity,0.2,2)*100)/100;
      b.setBrightness(value); hint('brightness',Math.round(value*100));
    }
  }
  function finish(event?:PointerEvent, cancelled=false) {
    const g=gesture;
    if(!g || (event && g.id!==event.pointerId)) return;
    gesture=null;active.value=false;clearHold();
    if(g.mode==='speed') {b.setRate(g.rate); if(!cancelled) hint('speed',g.rate);}
    if(!cancelled && event && g.mode==='seek' && previewTime.value!==null) b.seek(previewTime.value);
    if(!cancelled && event && g.mode==='pending') queueTap(g,event);
    previewTime.value=null;
    try { if(g.target.hasPointerCapture(g.id)) g.target.releasePointerCapture(g.id); } catch {}
  }
  function cancel() {finish(undefined,true);clearTap();}
  const up = (event:PointerEvent) => finish(event);
  const lost = (event:PointerEvent) => {if(gesture?.id===event.pointerId) cancel();};
  function wheel(event:WheelEvent) {
    if(!b.settings().mouse || !b.ready() || event.deltaY===0 || event.ctrlKey) return;
    event.preventDefault();
    const value=clamp(b.volume()+(event.deltaY<0?5:-5),0,100);
    b.setVolume(value);hint(value===0?'mute':'volume',value);
  }
  function auxiliary(event:MouseEvent) {
    if(event.button!==1 || !b.settings().mouse || !b.ready()) return;
    event.preventDefault();clearTap();b.fullscreen();
  }
  const visibility = () => {if(document.hidden) cancel();};
  onMounted(()=>{
    window.addEventListener('blur',cancel);
    window.addEventListener('pointerup',up);
    window.addEventListener('pointercancel',lost);
    document.addEventListener('visibilitychange',visibility);
  });
  onBeforeUnmount(()=>{
    cancel();
    window.removeEventListener('blur',cancel);
    window.removeEventListener('pointerup',up);
    window.removeEventListener('pointercancel',lost);
    document.removeEventListener('visibilitychange',visibility);
  });
  return {active,previewTime,down,move,up,lost,wheel,auxiliary,cancel};
}
