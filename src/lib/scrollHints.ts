// ENTWURF (Vorschau, nicht übernehmen): Hinweis aufs Weiterscrollen in allen Scrollflächen.
// Variante per `?scrollhint=a|b` (bleibt in localStorage `pk.scrollHint`):
//   a = weiche Kante + kleiner Pfeil (nur Zeichen, nicht zum Antippen)
//   b = kurze Kante + Knopf „Mehr“ (unten) bzw. runder Pfeil-Knopf (rechts), Antippen scrollt weiter
const AREAS = '.pane, .scroll, .board, .contacts, .shelf-body, .news-body, .dn-col, .year-grid, .plan, .tabs, .results, .tg-body, .shelf-tabs, .ct-cats, .home.compact';
const SIDES = ['up', 'down', 'left', 'right'] as const;
type Side = (typeof SIDES)[number];

/** Welche Seiten verbergen noch Inhalt? (1 px Spielraum: Safari rundet Bruchteile) */
export function hiddenSides(el: { scrollTop: number; scrollLeft: number; clientHeight: number; clientWidth: number; scrollHeight: number; scrollWidth: number }): Set<Side> {
  const s = new Set<Side>();
  if (el.scrollTop > 1) s.add('up');
  if (el.scrollHeight - el.clientHeight - el.scrollTop > 1) s.add('down');
  if (el.scrollLeft > 1) s.add('left');
  if (el.scrollWidth - el.clientWidth - el.scrollLeft > 1) s.add('right');
  return s;
}

export function startScrollHints() {
  const param = new URLSearchParams(location.search).get('scrollhint');
  if (param) localStorage.setItem('pk.scrollHint', param);
  const variant = localStorage.getItem('pk.scrollHint');
  if (variant !== 'a' && variant !== 'b') return;
  document.documentElement.dataset.sh = variant;
  const layer = document.createElement('div');
  layer.className = 'sh-layer';
  document.body.appendChild(layer);
  const sizes = new ResizeObserver(() => schedule());
  const seen = new WeakSet<Element>();
  let frame = 0;
  const schedule = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; update(); }); };

  function update() {
    layer.replaceChildren();
    for (const el of document.querySelectorAll<HTMLElement>(AREAS)) {
      if (!seen.has(el)) { seen.add(el); sizes.observe(el); }
      const hidden = hiddenSides(el);
      for (const side of SIDES) el.classList.toggle(`sh-${side}`, hidden.has(side));
      el.classList.add('sh-area');
      addButton(el, hidden);
    }
  }

  function addButton(el: HTMLElement, hidden: Set<Side>) {
    const r = el.getBoundingClientRect();
    const down = hidden.has('down') && r.height >= 120;
    if (!down && !(hidden.has('right') && r.width >= 120)) return;
    const inset = variant === 'a' ? 16 : 30;
    const x = down ? r.left + r.width / 2 : r.right - (r.height < 60 ? 22 : inset);
    const y = down ? r.bottom - inset : r.top + r.height / 2;
    // nur, wenn die Fläche dort auch zu sehen ist (nicht unter einem Fenster)
    const top = document.elementFromPoint(x, y);
    if (!top || !el.contains(top)) return;
    const b = document.createElement(variant === 'a' ? 'span' : 'button');
    if (b instanceof HTMLButtonElement) b.type = 'button';
    b.className = variant === 'a' ? 'sh-mark' : down ? 'sh-more' : 'sh-next';
    if (variant === 'a') b.setAttribute('aria-hidden', 'true');
    else b.setAttribute('aria-label', down ? 'Weiter nach unten scrollen' : 'Weiter nach rechts scrollen');
    b.innerHTML = (down && variant === 'b' ? '<span>Mehr</span>' : '') + `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="${down ? 'm6 9 6 6 6-6' : 'm9 6 6 6-6 6'}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    b.style.left = `${x}px`;
    b.style.top = `${y}px`;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    b.onclick = () => el.scrollBy(down ? { top: el.clientHeight * 0.8, behavior: smooth ? 'smooth' : 'auto' } : { left: el.clientWidth * 0.8, behavior: smooth ? 'smooth' : 'auto' });
    layer.appendChild(b);
  }

  addEventListener('scroll', schedule, { capture: true, passive: true });
  addEventListener('resize', schedule);
  new MutationObserver((list) => { if (list.some((m) => !layer.contains(m.target))) schedule(); }).observe(document.body, { childList: true, subtree: true });
  schedule();
}
