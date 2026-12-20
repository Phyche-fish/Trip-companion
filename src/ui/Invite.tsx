import { useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import { Copy, Plus, Share, SquareArrowOutUpRight } from 'lucide-react';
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

/** Shown in Safari. The icon made from this page keeps the invite, so nobody has to paste anything. */
export function AddIcon({ onSkip }: { onSkip: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = <button type="button" className="btn" onClick={async () => { try { await navigator.clipboard.writeText(location.href); setCopied(true); } catch { /* the address bar still works */ } }}><Copy size={18} aria-hidden /> {copied ? 'Link copied 已复制' : 'Copy the link 复制链接'}</button>;
  return <main className="welcome">
    <img src="./icon.svg" alt="" width="76" height="76" />
    {insideAnotherApp ? <>
      <h1>Open this in {browser}<span lang="zh-CN">请用 {browser} 打开</span></h1>
      <ol><li><b>1</b><p>Tap the menu in the corner, often shown as ⋯<span lang="zh-CN">点右上角的 ⋯</span></p></li>
        <li><b>2</b><p>Choose <strong>Open in {browser}</strong> or <strong>Open in Browser</strong> <SquareArrowOutUpRight size={18} aria-hidden /><span lang="zh-CN">选择“在浏览器打开”</span></p></li></ol>
      <p className="hint">Can't find it? Copy the link and paste it into {browser}.<span lang="zh-CN">找不到？复制链接，粘贴到 {browser}。</span></p>{copy}
    </> : <>
      <h1>Join the family trip<span lang="zh-CN">加入家庭旅行计划</span></h1>
      <ol><li><b>1</b><p>Tap <strong>Share</strong> <Share size={19} aria-hidden /> in Safari. If you can't see it, tap ⋯ first.<span lang="zh-CN">点 Safari 的“共享”按钮。看不到就先点 ⋯</span></p></li>
        <li><b>2</b><p>Scroll down and tap <strong>Add to Home Screen</strong> <Plus size={19} aria-hidden />, then <strong>Add</strong>.<span lang="zh-CN">往下滑，点“添加到主屏幕”，再点“添加”</span></p></li>
        <li><b>3</b><p>Open the new <strong>Trip</strong> icon and type your name.<span lang="zh-CN">打开新的 Trip 图标，输入名字</span></p></li></ol>
      {copy}<button type="button" className="quiet" onClick={onSkip}>Use it in Safari without an icon<span lang="zh-CN">不加图标，直接使用</span></button>
    </>}
  </main>;
}

export function Welcome({ app, family, onDone, onSkip }: { app: AppState; family: Family; onDone: () => void; onSkip: () => void }) {
  const [name, setName] = useState(app.me.name), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  return <main className="welcome"><img src="./icon.svg" alt="" width="76" height="76" />
    <h1>What's your name?<span lang="zh-CN">你叫什么名字？</span></h1>
    <p className="hint">Your family will see it next to your comments and changes.<span lang="zh-CN">家人会在你的留言和修改旁看到它。</span></p>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (!name.trim()) return setError('Type your name first. 请先输入名字。');
      setBusy(true);
      try { await app.join(family, name, false); onDone(); } catch (x) { setError(x instanceof SyncError && x.why === 'offline' ? "Can't connect right now. Check your internet and try again. 无法连接，请检查网络后再试。" : EXPLAIN[x instanceof SyncError ? x.why : 'server']); setBusy(false); }
    }}>
      <input aria-label="Your name" value={name} maxLength={30} onChange={(e) => { setName(e.target.value); setError(''); }} autoComplete="given-name" enterKeyHint="go" />
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Joining 正在加入' : 'Join 加入'}</button></form>
    <button type="button" className="quiet" onClick={onSkip}>Not now<span lang="zh-CN">以后再说</span></button></main>;
}
