// Verdeckte Eingabe im Terminal (Passwort). Ohne Terminal (Pipe): erste Zeile von stdin.
import { createInterface } from 'node:readline';

export function readSecret(
  question: string,
  input: NodeJS.ReadableStream = process.stdin,
  output: NodeJS.WritableStream = process.stdout,
): Promise<string> {
  const tty = Boolean((input as { isTTY?: boolean }).isTTY);
  const rl = createInterface({ input, output, terminal: tty });
  if (tty) {
    output.write(question);
    // Getippte Zeichen nicht anzeigen
    (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = () => {};
  }
  return new Promise((resolve) => {
    rl.once('line', (line) => {
      if (tty) output.write('\n');
      resolve(line);
      rl.close();
    });
    rl.once('close', () => resolve(''));
  });
}
