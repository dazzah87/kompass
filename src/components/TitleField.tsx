// Titel in „Neuer Termin“ und „Neue Aufgabe“: fehlt er beim Speichern, steht der Hinweis direkt darunter und das Feld hat den Fokus.
import { useEffect, useId, useRef } from 'react';

export const TITLE_MISSING = 'Bitte einen Titel eingeben';

/** `tries`: wie oft ohne Titel gespeichert wurde (0 = noch nicht) – jeder Versuch setzt den Fokus erneut */
export function TitleField({
  value,
  onChange,
  placeholder,
  autoFocus,
  tries,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  tries: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const missing = tries > 0 && !value.trim();
  useEffect(() => {
    if (tries) input.current?.focus();
  }, [tries]);
  return (
    <div className="field">
      <input
        ref={input}
        data-autofocus={autoFocus || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={120}
        aria-label="Titel"
        aria-invalid={missing || undefined}
        aria-describedby={missing ? id : undefined}
      />
      {missing && (
        <p id={id} className="hint err-text u-m-0" role="alert">
          {TITLE_MISSING}
        </p>
      )}
    </div>
  );
}
