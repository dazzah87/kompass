import { describe, expect, it } from 'vitest';
import { STATIONS, applianceKind, applyItems, leftNow, leftText, nextStation, operationState, playState, type Appliance } from './home';

const base: Appliance = { id: 'w', name: 'Waschmaschine', kind: 'washer', connected: true, state: 'ready', left: null, progress: null, at: 0 };

describe('Home: Sender', () => {
  it('nur https-Streams (sonst blockiert Safari sie auf der https-Seite)', () => {
    for (const s of STATIONS) expect(s.stream.startsWith('https://'), s.id).toBe(true);
  });
  it('„Weiter“ springt zum nächsten Sender, am Ende wieder zum ersten', () => {
    expect(nextStation('info').id).toBe('eins');
    expect(nextStation(STATIONS[STATIONS.length - 1]!.id).id).toBe(STATIONS[0]!.id);
    expect(nextStation(null).id).toBe(STATIONS[0]!.id);
  });
});

describe('Home: Sonos-Zustand', () => {
  it('übersetzt die Zustände, Unbekanntes ist „idle“', () => {
    expect(playState('PLAYBACK_STATE_PLAYING')).toBe('playing');
    expect(playState('PLAYBACK_STATE_PAUSED')).toBe('paused');
    expect(playState('PLAYBACK_STATE_BUFFERING')).toBe('buffering');
    expect(playState('PLAYBACK_STATE_IDLE')).toBe('idle');
    expect(playState(undefined)).toBe('idle');
  });
});

describe('Home: Hausgeräte', () => {
  it('nur Waschmaschine, Trockner, Waschtrockner', () => {
    expect(applianceKind('Washer')).toBe('washer');
    expect(applianceKind('WasherDryer')).toBe('washerDryer');
    expect(applianceKind('Oven')).toBeNull();
  });
  it('Betriebszustand', () => {
    expect(operationState('BSH.Common.EnumType.OperationState.Run')).toBe('running');
    expect(operationState('BSH.Common.EnumType.OperationState.Finished')).toBe('done');
    expect(operationState('irgendwas')).toBe('ready');
  });
  it('Restzeit und Fortschritt aus Ereignissen, beim Ende wieder leer', () => {
    let a = applyItems(base, [{ key: 'BSH.Common.Status.OperationState', value: 'BSH.Common.EnumType.OperationState.Run' }, { key: 'BSH.Common.Option.RemainingProgramTime', value: 4320 }, { key: 'BSH.Common.Option.ProgramProgress', value: 61.6 }], 1000);
    expect(a).toMatchObject({ state: 'running', left: 4320, progress: 62, at: 1000 });
    expect(base.state).toBe('ready'); // rein: Vorlage unverändert
    a = applyItems(a, [{ key: 'BSH.Common.Status.OperationState', value: 'BSH.Common.EnumType.OperationState.Finished' }], 2000);
    expect(a).toMatchObject({ state: 'done', left: null, progress: null });
  });
  it('Restzeit zählt nur beim Laufen herunter, nie unter 0', () => {
    expect(leftNow({ state: 'running', left: 600, at: 0 }, 120_000)).toBe(480);
    expect(leftNow({ state: 'paused', left: 600, at: 0 }, 120_000)).toBe(600);
    expect(leftNow({ state: 'running', left: 60, at: 0 }, 600_000)).toBe(0);
  });
  it('Restzeit als Text', () => {
    expect(leftText(4320)).toBe('1 Std. 12 Min.');
    expect(leftText(3600)).toBe('1 Std.');
    expect(leftText(20)).toBe('1 Min.');
  });
});
