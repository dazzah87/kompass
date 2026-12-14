// Ganzseitige Hinweise vor dem Start (Laden, Kompass-Rechner nicht erreichbar)
import { REACH_HINT } from '../lib/contact';

export function Splash({ text, hint }: { text: string; hint?: string }) {
  return (
    <div className="auth">
      <p className="muted u-center">
        {text}
        {hint && (
          <>
            <br />
            {hint}
          </>
        )}
      </p>
    </div>
  );
}
export const Unreachable = () => <Splash text="Kompass-Rechner nicht erreichbar …" hint={REACH_HINT} />;
