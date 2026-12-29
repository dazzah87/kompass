// „Regal“ neben der Bühne: Reiter Radio · Alben · Interpreten und Suche. Plex-Reiter nur, wenn Plex verbunden ist.
// Radio steht sofort da; die Plex-Listen lädt das Regal still im Hintergrund vor, damit der Reiter gleich voll ist.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import { PLEX_KINDS, type PlexKind } from '../../../../shared/addons/music/plex';
import { plexApi } from '../apiPlex';
import { useSyncExternalStore } from 'react';
import { shelfJump, type Jump } from '../lib/jump';
import { radio } from '../lib/radio';
import { plexList, PlexShelf, PlexSearch } from './PlexBrowse';
import { StationPicks } from './stations';
import { SlideMark } from '../../../components/SlideMark';

type Tab = 'radio' | PlexKind;
const LABEL: Record<PlexKind, string> = { album: 'Alben', artist: 'Interpreten' };

/** onRadio: meldet, ob gerade der Reiter Radio zu sehen ist (dann zeigt HomeView „Kurz gemeldet“) */
export function Shelf({ onRadio }: { onRadio?: (radio: boolean) => void } = {}) {
  const plexState = useQuery({ queryKey: ['home', 'plex'], queryFn: plexApi.home, staleTime: 60_000 }).data;
  const plex = plexState?.configured ?? false;
  const onlyRadio = plexState?.configured === false; // erst wenn es feststeht, sonst springen die Sender mit Plex kurz auf groß
  const s = useSyncExternalStore(radio.subscribe, radio.get);
  const qc = useQueryClient();
  useEffect(() => {
    if (!plex) return;
    // kurz warten: erst Radio und Senderlogos, dann Plex (fehlschlagen darf es still, der Reiter lädt dann selbst)
    const t = setTimeout(() => {
      for (const k of PLEX_KINDS) void qc.prefetchQuery(plexList(k.kind));
    }, 300);
    return () => clearTimeout(t);
  }, [plex, qc]);
  const [tab, setTab] = useState<Tab>('radio');
  const [q, setQ] = useState('');
  // Sprung vom Player: Album bzw. Interpret im passenden Reiter öffnen, von oben. Nur einmal – der Wunsch ist danach verbraucht.
  const wish = useSyncExternalStore(shelfJump.subscribe, shelfJump.get);
  const [jump, setJump] = useState<Jump | null>(null);
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!wish) return;
    setTab(wish.kind);
    setQ('');
    setJump(wish);
    body.current?.scrollTo(0, 0);
    body.current?.closest('.home')?.scrollTo(0, 0); // iPhone: dort scrollt der ganze Bereich
    shelfJump.done();
  }, [wish]);
  const shown: Tab = plex ? tab : 'radio';
  const tabs: [Tab, string][] = [['radio', 'Radio'], ...(plex ? PLEX_KINDS.map((k): [Tab, string] => [k.kind, LABEL[k.kind]]) : [])];
  const searching = plex && q.trim().length >= 2;
  const radioShown = !searching && shown === 'radio';
  useEffect(() => onRadio?.(radioShown), [radioShown, onRadio]);
  return (
    <section className={`card shelf${onlyRadio ? ' only-radio' : ''}`} aria-label="Musik wählen">
      <div className="shelf-head">
        {tabs.length > 1 && (
          <SlideMark className="seg shelf-tabs" role="tablist" aria-label="Quelle">
            {tabs.map(([t, label]) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={!searching && shown === t}
                onClick={() => {
                  setTab(t);
                  setJump(null);
                  setQ('');
                }}
              >
                {label}
              </button>
            ))}
          </SlideMark>
        )}
        {plex && (
          <label className="shelf-search">
            <Search size={20} aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Plex durchsuchen …"
              aria-label="Plex durchsuchen"
              enterKeyHint="search"
              maxLength={100}
            />
            {q && (
              <button type="button" className="btn ghost icon sm" onClick={() => setQ('')} aria-label="Suche leeren">
                <X size={16} />
              </button>
            )}
          </label>
        )}
      </div>
      <div className="shelf-body" ref={body}>
        {searching ? (
          <PlexSearch q={q.trim()} />
        ) : shown === 'radio' ? (
          <StationPicks on={s.playing && s.source === 'radio' ? s.stationId : null} onPick={(id) => radio.play(id)} />
        ) : (
          <PlexShelf key={`${shown}-${jump?.n ?? 0}`} kind={shown} start={jump ?? undefined} />
        )}
      </div>
    </section>
  );
}
