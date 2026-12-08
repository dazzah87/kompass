// Für alle Tests: Passwort-Hashes und Sicherungs-Schlüssel mit kleinen Werten (schnell).
// Die echten OWASP-Werte prüfen server/hash-upgrade.test.ts und server/offsite.test.ts.
import { setOffsiteTestCost } from './offsiteCrypto.ts';
import { setHashTestCost } from './passwords.ts';

setHashTestCost({ N: 2 ** 10, r: 8, p: 1 });
setOffsiteTestCost({ N: 2 ** 10, r: 8, p: 1 });
