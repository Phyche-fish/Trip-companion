import { useEffect, useMemo, useRef, useState } from 'react';
import qrcode from 'qrcode-generator';
import { Compass, Copy, Ellipsis, Share, SquarePlus } from 'lucide-react';
import type { Family } from '../domain/types';
import { EXPLAIN, SyncError } from '../data/family';
import type { AppState } from '../state/useApp';

const ua = navigator.userAgent;
export const isApple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
export const isInstalled = () => (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
/** WeChat and other apps open links in a window of their own, which can't make a Home Screen icon. */
export const insideAnotherApp = /MicroMessenger|FBAN|FBAV|Instagram|Line\//i.test(ua) || (isApple && !/Safari\//.test(ua));

const browser = isApple ? 'Safari' : 'Chrome';

export function Qr({ text }: { text: string }) {
  const { n, d } = useMemo(() => {
    const q = qrcode(0, 'L'); q.addData(text); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    return { n: n + 8, d };
  }, [text]);
  return <svg className="qr" viewBox={`0 0 ${n} ${n}`} role="img" aria-label="QR code with the invite link" shapeRendering="crispEdges"><path fill="#fff" d={`M0 0h${n}v${n}H0z`} /><path fill="#000" d={d} /></svg>;
}

interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let offer: InstallEvent | null = null;
/** Android offers one-tap installing. Keep the offer until someone wants it. */
export function watchInstall() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallEvent; dispatchEvent(new Event('tc-install')); });
  addEventListener('appinstalled', () => { offer = null; dispatchEvent(new Event('tc-install')); });
}
export function useInstallOffer() {
  const [can, setCan] = useState(!!offer);
  useEffect(() => { const f = () => setCan(!!offer); f(); addEventListener('tc-install', f); return () => removeEventListener('tc-install', f); }, []);
  return can;
}

/** Turns the page into an app. The icon made here keeps the invite and the name, so it opens straight to the plan. */
export function AddIcon({ onBack }: { onBack: () => void }) {
  const [copied, setCopied] = useState(false), can = useInstallOffer();
  if (can && !insideAnotherApp) return <main className="welcome"><img src="./icon.svg" alt="" width="96" height="96" />
    <h1>Get the app<span lang="zh-CN">安装应用</span></h1>
    <button type="button" className="btn primary" onClick={async () => { const e = offer; if (!e) return onBack(); await e.prompt(); await e.userChoice; offer = null; onBack(); }}>Install 安装</button>
    <button type="button" className="quiet" onClick={onBack}>Not now<span lang="zh-CN">以后再说</span></button></main>;
  return <main className="welcome">
    <img src="./icon.svg" alt="" width="76" height="76" />
    {insideAnotherApp ? <>
      <h1>To get the app, open this in {browser}<span lang="zh-CN">请用 {browser} 打开来安装</span></h1>
      <div className="do"><b>1</b><span className="key"><Ellipsis size={26} aria-hidden /></span><p>Tap the corner menu<span lang="zh-CN">点右上角菜单</span></p></div>
      <div className="do"><b>2</b><span className="key"><Compass size={26} aria-hidden /></span><p>Open in {browser}<span lang="zh-CN">在浏览器打开</span></p></div>
      <button type="button" className="btn" onClick={async () => { try { await navigator.clipboard.writeText(location.href); setCopied(true); } catch { /* the menu still works */ } }}><Copy size={18} aria-hidden /> {copied ? `Now paste it in ${browser} 已复制` : 'Or copy the link 复制链接'}</button>
    </> : <>
      <h1>Get the app<span lang="zh-CN">安装应用</span></h1>
      <div className="do"><b>1</b><span className="key"><Share size={26} aria-hidden /></span><p>Share<span lang="zh-CN">共享</span></p></div>
      <p className="hint">At the bottom or top of Safari. Can't see it? Tap ⋯ first.<span lang="zh-CN">在 Safari 底部或顶部。看不到？先点 ⋯</span></p>
      <div className="do"><b>2</b><span className="key"><SquarePlus size={26} aria-hidden /></span><p>Add to Home Screen<span lang="zh-CN">添加到主屏幕</span></p></div>
      <p className="hint">Scroll down the list to find it, then tap Add.<span lang="zh-CN">往下滑就能找到，再点“添加”</span></p>
      <p className="then">Then close Safari and open <strong>Trip</strong> from your Home Screen.<span lang="zh-CN">然后从主屏幕打开 Trip。</span></p>
    </>}
    <button type="button" className="quiet" onClick={onBack}>Not now<span lang="zh-CN">以后再说</span></button>
  </main>;
}

export function Welcome({ app, family, known, onDone, onSkip }: { app: AppState; family: Family; known: string; onDone: (name: string) => void; onSkip: () => void }) {
  const [name, setName] = useState(known || app.me.name), [error, setError] = useState(''), [busy, setBusy] = useState(!!known);
  async function go() {
    if (!name.trim()) return setError('Type your name first. 请先输入名字。');
    setBusy(true); setError('');
    try { await app.join(family, name, false); onDone(name.trim()); } catch (x) { setError(x instanceof SyncError && x.why === 'offline' ? "Can't connect right now. Check your internet and try again. 无法连接，请检查网络后再试。" : EXPLAIN[x instanceof SyncError ? x.why : 'server']); setBusy(false); }
  }
  const began = useRef(false);
  useEffect(() => { if (known && !began.current) { began.current = true; void go(); } }, []);
  if (known && busy) return <main className="welcome" aria-busy="true"><img src="./icon.svg" alt="" width="96" height="96" /><h1>Opening your trip<span lang="zh-CN">正在打开行程</span></h1></main>;
  return <main className="welcome"><img src="./icon.svg" alt="" width="76" height="76" />
    <h1>What's your name?<span lang="zh-CN">你叫什么名字？</span></h1>
    <p className="hint">Your family will see it next to your comments and changes.<span lang="zh-CN">家人会在你的留言和修改旁看到它。</span></p>
    <form onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <input aria-label="Your name" value={name} maxLength={30} onChange={(e) => { setName(e.target.value); setError(''); }} autoComplete="given-name" enterKeyHint="go" />
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Joining 正在加入' : 'Join 加入'}</button></form>
    <button type="button" className="quiet" onClick={onSkip}>Not now<span lang="zh-CN">以后再说</span></button></main>;
}
