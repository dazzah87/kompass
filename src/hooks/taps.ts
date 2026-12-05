import { useState } from 'react';
import { tapGuard } from '../lib/taps';

/** Doppel-Tipp-Schutz für eine Ansicht (siehe src/lib/taps.ts) – bleibt über alle Neuzeichnungen derselbe */
export const useTapGuard = () => useState(tapGuard)[0];
