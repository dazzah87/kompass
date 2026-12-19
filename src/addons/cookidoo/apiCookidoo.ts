// API-Ergänzung: Einkaufsliste ⇄ Cookidoo (gleicher Vertrag wie src/api.ts, Anschluss src/apiClient.ts – Typen kommen aus dem Server).
import { client, ok } from '../../apiClient';

export const cookidooApi = {
  status: () => ok(client.cookidoo.$get()),
  badge: () => ok(client.cookidoo.badge.$get()),
  connect: (email: string, password: string) => ok(client.cookidoo.connect.$post({ json: { email, password } })),
  sync: () => ok(client.cookidoo.sync.$post()),
  disconnect: () => ok(client.cookidoo.$delete()),
};
