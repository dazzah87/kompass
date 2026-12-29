// Liste, deren Zeilen beim Anlegen, Abhaken und Umsortieren an ihren Platz gleiten (src/lib/glide.ts).
// Klasse statt Hook: Nur getSnapshotBeforeUpdate kann die alten Plätze messen, bevor React die Seite ändert.
import { Component, createRef, type ReactNode } from 'react';
import { enterRow, glideRow, placeOf, type Place } from '../lib/glide';

interface Props {
  /** Reihenfolge der Zeilen; jede Zeile trägt ihre id als data-glide */ ids: string[];
  /** Andere Auswahl (Filter, Routine) ⇒ andere Liste: dann ohne Gleiten */ scope?: string;
  className?: string;
  children: ReactNode;
}

export class GlideList extends Component<Props> {
  private box = createRef<HTMLDivElement>();

  private rows = () =>
    [...(this.box.current?.children ?? [])].filter((e): e is HTMLElement => e instanceof HTMLElement && !!e.dataset.glide);

  override getSnapshotBeforeUpdate(prev: Props): Map<string, Place> | null {
    const { ids, scope } = this.props;
    // erstes Laden (vorher leer) erscheint sofort
    if (!prev.ids.length || prev.scope !== scope || prev.ids.join() === ids.join()) return null;
    return new Map(this.rows().map((el) => [el.dataset.glide!, placeOf(el)]));
  }

  override componentDidUpdate(_prev: Props, _state: unknown, before: Map<string, Place> | null) {
    if (!before) return;
    for (const el of this.rows()) {
      const from = before.get(el.dataset.glide!);
      if (from) glideRow(el, from);
      else enterRow(el);
    }
  }

  override render() {
    return (
      <div ref={this.box} className={`glide-list ${this.props.className ?? ''}`.trim()}>
        {this.props.children}
      </div>
    );
  }
}
