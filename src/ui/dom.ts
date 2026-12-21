import { audio } from '../audio/audio';
import { haptic } from '../platform/platform';

type Child = Node | string | number | null | undefined | false | Child[];
type Attrs = Record<string, unknown> & { class?: string; style?: string };

export function h(tag: string, attrs: Attrs | null = null, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') {
        const ev = k.slice(2).toLowerCase();
        if (ev === 'tap') bindTap(el, v as (e: Event) => void);
        else el.addEventListener(ev, v as EventListener);
      } else if (k === 'class') el.className = String(v);
      else if (k === 'style') el.setAttribute('style', String(v));
      else if (k === 'html') el.innerHTML = String(v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  append(el, children);
  return el;
}

function append(el: HTMLElement, children: Child[]) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

/** Fast tap: fires on pointerup inside the element, with press feedback and a click sound. */
export function bindTap(el: HTMLElement, fn: (e: Event) => void, opts: { sound?: boolean } = {}) {
  let down = false;
  let sx = 0, sy = 0;
  el.addEventListener('pointerdown', (e) => {
    down = true;
    sx = e.clientX;
    sy = e.clientY;
    el.classList.add('pressed');
  });
  const clear = () => {
    down = false;
    el.classList.remove('pressed');
  };
  el.addEventListener('pointerleave', clear);
  el.addEventListener('pointercancel', clear);
  el.addEventListener('pointerup', (e) => {
    if (!down) return;
    clear();
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 18) return;
    if (el.hasAttribute('disabled') || el.classList.contains('disabled')) {
      audio.sfx('invalid');
      return;
    }
    audio.unlock();
    if (opts.sound !== false) audio.sfx('tap');
    haptic.tick();
    fn(e);
  });
}

export function btn(label: Child, onTap: () => void, cls = '', disabled = false): HTMLElement {
  return h('button', { class: `btn ${cls}`, onTap, disabled }, label);
}

export function clear(el: HTMLElement) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

let toastTimer = 0;
export function toast(msg: string, kind: 'info' | 'bad' | 'good' = 'info') {
  let t = document.getElementById('toast');
  if (!t) {
    t = h('div', { id: 'toast' });
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.className = `show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t!.className = kind), 1800);
}

export interface ModalHandle {
  close: () => void;
  el: HTMLElement;
}

export function modal(content: HTMLElement, opts: { dismiss?: boolean; cls?: string; onClose?: () => void } = {}): ModalHandle {
  const back = h('div', { class: `modal-back ${opts.cls ?? ''}` });
  const box = h('div', { class: 'modal' }, content);
  back.appendChild(box);
  document.getElementById('app')!.appendChild(back);
  requestAnimationFrame(() => back.classList.add('in'));
  const close = () => {
    back.classList.remove('in');
    setTimeout(() => back.remove(), 200);
    opts.onClose?.();
  };
  if (opts.dismiss !== false) {
    back.addEventListener('pointerup', (e) => {
      if (e.target === back) close();
    });
  }
  return { close, el: box };
}

export function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

export function confirmModal(title: string, body: string, yes: string, onYes: () => void, danger = false) {
  const m = modal(
    h('div', { class: 'confirm' },
      h('h3', null, title),
      h('p', null, body),
      h('div', { class: 'row' },
        btn('Cancel', () => m.close(), 'ghost'),
        btn(yes, () => { m.close(); onYes(); }, danger ? 'danger' : 'primary'),
      ),
    ),
  );
}
