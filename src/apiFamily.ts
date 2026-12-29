// API-Ergänzung: Belohnungen, Wichtige Nummern, Eltern-PIN (gleicher Vertrag wie src/api.ts, Anschluss src/apiClient.ts – Typen kommen aus dem Server).
import { client, ok } from './apiClient';
import { repeatable } from './lib/writeId';

type Json<T> = T extends (args: { json: infer J }) => unknown ? J : never;
export type RewardInput = Json<typeof client.rewards.$post>;
export type ContactInput = Json<typeof client.contacts.$post>;

export const familyApi = {
  rewards: () => ok(client.rewards.$get()),
  addReward: (r: RewardInput) => ok(client.rewards.$post({ json: r })),
  updateReward: (id: string, r: RewardInput) => ok(client.rewards[':id'].$patch({ param: { id }, json: r })),
  deleteReward: (id: string) => ok(client.rewards[':id'].$delete({ param: { id } })),
  redeem: repeatable((writeId, id: string, memberId: string) =>
    ok(client.rewards[':id'].redeem.$post({ param: { id }, json: { memberId, writeId } })),
  ),
  undoRedeem: (id: string) => ok(client.redemptions[':id'].$delete({ param: { id } })),
  fulfill: (id: string, done: boolean) => ok(client.redemptions[':id'].$patch({ param: { id }, json: { done } })),
  pin: () => ok(client.pin.$get()),
  setPin: (pin: string) => ok(client.pin.$put({ json: { pin } })),
  removePin: () => ok(client.pin.$delete()),
  resetPinLock: () => ok(client.pin['reset-lock'].$post()),
  unlock: (pin: string) => ok(client.pin.unlock.$post({ json: { pin } })),
  extend: () => ok(client.pin.extend.$post()),
  lock: () => ok(client.pin.lock.$post()),
  contacts: () => ok(client.contacts.$get()),
  addContact: (c: ContactInput) => ok(client.contacts.$post({ json: c })),
  updateContact: (id: string, c: ContactInput) => ok(client.contacts[':id'].$patch({ param: { id }, json: c })),
  deleteContact: (id: string) => ok(client.contacts[':id'].$delete({ param: { id } })),
  holidayHealth: () => ok(client.holidays.health.$get()),
};
