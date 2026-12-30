// Prüfhilfen für die Barrierefreiheit (e2e/barrierefrei*.spec.ts)
import type { Page } from '@playwright/test';

/** Antippbares, das zu klein ist: 21 px über/unter/neben der Mitte trifft nichts davon – und auch kein anderes
 *  Bedienelement (dann wäre es eine Frage des Abstands). Termine im Raster/Monat sind so groß wie ihre Dauer: ausgenommen. */
export function tooSmall(page: Page) {
  return page.evaluate(() => {
    const SEL =
      'button, a[href], [role="button"], [role="tab"], [role="switch"], [role="radio"], input:not([type="hidden"]), select, textarea';
    // .mday: Tageszahl im Monat ist der Knopf für VoiceOver/Tastatur – mit dem Finger ist die ganze Kachel antippbar
    // .yd: Tage im Jahr sind am iPad bewusst kompakt (ganzes Jahr ohne Scrollen, docs/produkt/schule-urlaub.md), daneben gibt es
    // „Urlaub eintragen“; am iPhone sind sie ≥ 44 px (e2e/urlaub.spec.ts)
    const SKIP = '.blk, .mchip, .mbar, .adbar, .mcell, .mday, .crowd, .yd';
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(SEL)) {
      if (el.matches(SKIP) || el.closest('[inert]')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cx = r.left + r.width / 2,
        cy = r.top + r.height / 2;
      const centre = document.elementFromPoint(cx, cy);
      if (!centre || !(el === centre || el.contains(centre))) continue; // verdeckt oder außerhalb
      // nur in der Richtung prüfen, in der das Element selbst kleiner als 44 px ist
      const pts: [number, number][] = [
        ...(r.height < 44
          ? ([
              [cx, cy - 21],
              [cx, cy + 21],
            ] as [number, number][])
          : []),
        ...(r.width < 44
          ? ([
              [cx - 21, cy],
              [cx + 21, cy],
            ] as [number, number][])
          : []),
      ];
      // Rand eines Scrollbereichs (z. B. erste Zeile, ganz oben angeheftete Überschrift): dort schneidet der Browser ab
      let clip: Element | null = el.parentElement;
      while (clip && getComputedStyle(clip).overflowY === 'visible') clip = clip.parentElement;
      const c = clip?.getBoundingClientRect();
      const miss = pts.some(([x, y]) => {
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
        if (c && (y < c.top || y > c.bottom || x < c.left || x > c.right)) return false;
        const hit = document.elementFromPoint(x, y);
        if (!hit || el === hit || el.contains(hit)) return false;
        if (hit.closest('.form-acts') && !el.closest('.form-acts')) return false; // angeheftete Knöpfe am Fensterrand: beim Scrollen frei
        if (hit.closest(SEL)) return false; // trifft ein anderes Bedienelement: Abstandsfrage, kein zu kleines Ziel
        (window as unknown as { lastMiss?: string }).lastMiss = hit.outerHTML.slice(0, 80);
        return true;
      });
      if (miss)
        out.push(
          `${el.tagName.toLowerCase()}.${String(el.className).trim().replace(/\s+/g, '.')} „${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 24)}“ ${Math.round(r.width)}×${Math.round(r.height)} trifft ${(window as unknown as { lastMiss?: string }).lastMiss}`,
        );
    }
    return out;
  });
}

const ROLES = 'button|link|tab|switch|radio|checkbox|textbox|combobox|menuitem|menuitemradio|spinbutton|slider|searchbox|option';
/** Bedienelement ohne Namen im Bedienungshilfen-Baum des Browsers: „- button“ / „- button: Text“ (der Text ist dann
 *  nur Inhalt, kein Name) statt „- button "Name"“. VoiceOver sagte dort nur „Taste“. */
const NAMELESS = new RegExp(`^\\s*- (${ROLES})(?: \\[[^\\]]*\\])*(?::.*)?$`);

/** Alle Bedienelemente ohne Namen im Bereich (Standard: ganze Seite; offenes Fenster: 'dialog[open]') */
export async function nameless(page: Page, scope = 'body') {
  const snap = await page.locator(scope).last().ariaSnapshot();
  return snap
    .split('\n')
    .filter((l) => NAMELESS.test(l))
    .map((l) => l.trim().replace(/:$/, ''));
}

/** Knöpfe, die mehr zeigen, als ihr Name (samt Beschreibung) sagt: VoiceOver verschwiege z. B. „3°“, und per Sprachsteuerung
 *  fände man sie unter dem sichtbaren Text nicht (WCAG 2.5.3). Verglichen wird Wort für Wort, Kürzel („Fr“ in „Freitag“) zählen. */
export function unspoken(page: Page) {
  return page.evaluate(() => {
    const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('button[aria-label], [role="button"][aria-label], a[aria-label]')) {
      if (!el.getClientRects().length || el.closest('[inert]')) continue;
      const parts: string[] = [];
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const p = n.parentElement!;
        if (p.closest('[aria-hidden="true"]') || !p.getClientRects().length) continue;
        parts.push(n.textContent!);
      }
      const about = el.getAttribute('aria-describedby')?.split(' ') ?? [];
      const said = [el.getAttribute('aria-label'), ...about.map((id) => document.getElementById(id)?.textContent)].join(' ').toLowerCase();
      const missing = words(parts.join(' ')).filter((w) => !said.includes(w));
      if (missing.length) out.push(`„${el.getAttribute('aria-label')}“ verschweigt: ${missing.join(' ')}`);
    }
    return out;
  });
}
