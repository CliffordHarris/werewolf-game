import type { Choice, PhoneView } from './engine/phone.ts';

/** What the narrator's device, the room and the phones say to each other. Raise WIRE when a message changes shape. */
export const WIRE = 1;
export interface Name { id: string; name: string; color: string }

export type FromHost =
  | { t: 'open'; wire: number; secret: string; code: string; names: Name[]; claims: Record<string, string>; dealt: boolean }
  | { t: 'names'; names: Name[]; dealt: boolean }
  | { t: 'views'; views: Record<string, PhoneView> }
  | { t: 'free'; id: string }
  | { t: 'let'; ask: string; ok: boolean }
  /** Sent every few minutes, because free servers sleep when nothing arrives. */
  | { t: 'ping' }
  | { t: 'close' };
export type ToHost =
  | { t: 'opened'; room: string }
  /** `claims` holds a fingerprint of each player's phone, never the token itself. */
  | { t: 'claims'; claims: Record<string, string>; online: string[] }
  | { t: 'asking'; ask: string; id: string } | { t: 'gone'; ask: string }
  | { t: 'seen'; id: string }
  | { t: 'choice'; id: string; choice: Choice }
  | { t: 'replaced' } | { t: 'closed' } | { t: 'error'; why: string };
export type FromPhone =
  | { t: 'join'; wire: number; room: string; token: string }
  | { t: 'claim'; id: string } | { t: 'release' } | { t: 'seen' }
  | { t: 'choice'; choice: Choice };
export type ToPhone =
  | { t: 'names'; names: (Name & { taken: boolean })[]; dealt: boolean }
  | { t: 'asking'; name: string } | { t: 'refused' }
  | { t: 'mine'; id: string; name: string; dealt: boolean }
  | { t: 'view'; view: PhoneView }
  /** The narrator's device isn't connected just now. */
  | { t: 'away' }
  | { t: 'replaced' } | { t: 'closed' } | { t: 'error'; why: string };
