import { EventEmitter } from 'node:events';
import type { Topic } from '../shared/types.js';

/** Interner Ereignisbus: jede Aenderung wird an alle offenen Geraete (SSE) gemeldet. */
export const bus = new EventEmitter();
bus.setMaxListeners(200);
export const notify = (topic: Topic) => bus.emit('change', topic);
