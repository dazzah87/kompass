// Server-Sent Events lesen (Ereignis-Strom von Home Connect): Blöcke durch Leerzeile getrennt, Felder event/data/id.

export interface SseMessage { event: string; data: string; id: string }

/** Zerlegt angekommenen Text in fertige Nachrichten; der Rest (noch unvollständig) bleibt für den nächsten Aufruf */
export function parseSse(buffer: string): { messages: SseMessage[]; rest: string } {
  const text = buffer.replace(/\r\n?/g, '\n');
  const blocks = text.split('\n\n');
  const rest = blocks.pop() ?? '';
  const messages = blocks.flatMap((b) => {
    const m: SseMessage = { event: 'message', data: '', id: '' };
    const data: string[] = [];
    for (const line of b.split('\n')) {
      if (!line || line.startsWith(':')) continue;
      const i = line.indexOf(':');
      const field = i < 0 ? line : line.slice(0, i);
      const value = i < 0 ? '' : line.slice(i + 1).replace(/^ /, '');
      if (field === 'event') m.event = value;
      else if (field === 'data') data.push(value);
      else if (field === 'id') m.id = value;
    }
    m.data = data.join('\n');
    return b.trim() ? [m] : [];
  });
  return { messages, rest };
}
