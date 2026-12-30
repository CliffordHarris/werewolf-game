# Player Phones Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Players see their card and act on their own phones while the narrator still runs the game from the laptop.

**Architecture:** The laptop holds the only copy of the game and works out one view per player with pure functions. An in-memory room relays each view to its owner's phone and passes choices back. The laptop turns choices into a suggested engine action, applied only when the narrator confirms.

**Tech Stack:** Vite 8, React 19, TypeScript 7, Vitest 5, `@netlify/server` 0.2.4 (pinned exactly: Early Access), `ws` + `@types/ws` (dev only), `uqr` (QR code), playwright-core (browser checks).

**Spec:** `docs/superpowers/specs/2026-12-29-player-phones-design.md`

## Global Constraints

- All work stays on the `player-phones` branch. Never merge or push to `main`.
- Phones are Off by default. With them off, nothing changes and no connection is opened.
- Nothing secret about another player may reach a phone. Never send engine notes such as "Really the Lycan".
- The room never logs or stores roles, views, secrets, tokens or passcodes.
- Names are rendered as React text, never inside `dangerouslySetInnerHTML`.
- `Options`, `Config` and `GameRecord` keep their format.
- Player text says "they", never "he" or "she". No sounds or vibration on phones.
- Hold time is 1000 ms. The narrator passcode is 8+ characters and differs from the group passcode.
- Room closes after 15 minutes without the laptop or 60 minutes without activity.
- `netlify.toml` uses Node 24. The server handles only `/api/room`, with `scale: { max: 1 }`.
- Commits end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. A phone locks mid-turn and wakes: it returns to its own name and the current turn, with an earlier sent choice still shown. (Tasks 3, 6)
2. The narrator refreshes mid-turn or mid-pause: claims, choices, pause and open vote all survive. (Task 5)
3. Two people tap the same name together: one gets it, the other sees it taken and can pick again. (Task 3)
4. Undo or a narrator fix changes a turn or role: the phone updates and a choice made before it is ignored. (Task 2)
5. The app is open in two laptop tabs: the newer one takes over and the older says so, without the two fighting. (Task 3)

## Files

| File | Job |
|---|---|
| `src/engine/phone.ts`, `phone.test.ts` | Views, private notes, turns, suggestions |
| `src/engine/script.ts` | Adds the lines the narrator reads when phones are on |
| `src/wire.ts` | Message types shared by laptop, room and phone |
| `server/room.ts`, `room.test.ts` | The relay |
| `netlify/server/index.ts` | Netlify entry |
| `src/live.ts` | Reconnecting browser socket, used by laptop and phone |
| `src/ui/room.ts`, `Lobby.tsx`, `PhoneBar.tsx` | Laptop's room state, joining screen, in-game status |
| `src/phone/Phone.tsx`, `Turn.tsx`, `Card.tsx`, `phone.css` | Phone screens |
| `e2e/phones.mjs` | Browser check of whole games |

---

### Task 1: What each player may see

**Files:** Create `src/engine/phone.ts`, `src/engine/phone.test.ts`. Modify `src/engine/game.ts`, `src/ui/seats.ts` (move `awake` to `game.ts`, re-export it from `seats.ts`).

**Interfaces — produces:**

```ts
export type NightStyle = 'closed' | 'everyone';
export interface Choice { turn: string; ids: string[] | null } // [] is "nobody"; null is a finished decoy
/** Everything about phones that the engine doesn't know. Saved on the laptop. */
export interface PhoneState { night: NightStyle; paused: boolean; voting: boolean; round: number; choices: Record<string, Choice> }
export const freshPhones = (night: NightStyle): PhoneState => ({ night, paused: false, voting: false, round: 0, choices: {} });
export interface Person { id: string; name: string; color: string; alive: boolean; silenced: boolean; away: boolean; shown: string; role: RoleId | null }
export interface Card { role: RoleId; turned: boolean; side: string; ability: string; notes: string[] }
export interface PhoneView {
  me: string; scene: 'dealt' | 'night' | 'dawn' | 'day' | 'dusk' | 'over'; title: string; line: string;
  card: Card; people: Person[]; ask: Ask | null; read: string | null; won: boolean | null;
}
export interface Table { config: Config; actions: Action[]; now: Game; seen: Game } // seen is one action behind while paused
export function table(config: Config, actions: Action[], ph: PhoneState): Table;
export function notes(t: Table, id: string): string[];
export function view(t: Table, ph: PhoneState, id: string, started?: boolean): PhoneView; // started false gives scene 'dealt'
```

`Ask` is defined in Task 2; declare it here and return `ask: null`, `read: null`.

Rules the signatures don't show:
- Everything reads from `seen`, so during a pause phones stay on the role just played.
- `Person.shown` and `role` are filled only for the dead, following `options.reveal`: role name, "Werewolf"/"Not a werewolf", or nothing. At `over`, `role` is filled for everyone.
- Deaths from the night stay hidden at `dawn`: `alive`, `shown`, `silenced` and `away` match the evening before. Title "Dawn", line "Listen to the narrator."
- A Cursed player's `turned` stays false during the night it happens until their own step is reached.
- `side` reuses `SIDE` and `ownWin` from `Reveal.tsx`; move both into `phone.ts` and import them back. A turned Cursed gets the wolves' line.
- Notes, one string each: `You and Ben are in love.` / `Your pack: Ben and Cy.` / `Fellow Masons: Ben.` / `The werewolves: Ben and Cy.` / `Night 2: Ben is a werewolf.` / `Night 2: Ben is not a werewolf.` / `Night 2: Ben is the Seer.` / `Night 2: Ben is not the Seer.` / `Night 2: there is a werewolf among Ana, Ben and Cy.` / `Night 2: no werewolf among Ana, Ben and Cy.` / `Your cult: Ben.` / `You are a werewolf now.` / `You are the Seer now.` Each appears only once its step is reached (answers: once confirmed).

- [ ] **Step 1: Write failing tests** in `phone.test.ts`. Copy the small `cfg` helper from `game.test.ts`. Assertions:

```ts
it('gives a player their own card and nobody else’s', () => {
  const v = at(['seer', 'werewolf', ...V]); // view of p0 at the start
  expect(v.card.role).toBe('seer');
  expect(v.people.every(p => p.role === null && p.shown === '')).toBe(true);
});
it('tells the Seer the Lycan is a werewolf, and nothing more', () => {
  expect(seerChecks('lycan').card.notes).toEqual(['Night 1: P1 is a werewolf.']);
  expect(JSON.stringify(seerChecks('lycan'))).not.toMatch(/lycan/i);
});
it('hides night deaths until the day starts', () => {
  expect(person(atDawn, victim).alive).toBe(true);
  expect(person(atDay, victim).alive).toBe(false);
});
it('follows the reveal rule for the dead', () => { // reveal: role, side, none
  expect([shown('role'), shown('side'), shown('none')]).toEqual(['Werewolf', 'Werewolf', '']);
});
it('tells the Cursed only when they are called', () => {
  expect([duringPack.card.turned, atCursed.card.turned]).toEqual([false, true]);
});
it('never tells the wounded Tough Guy or a cult recruit', () => {
  expect(tough.card.notes).toEqual([]); expect(recruit.card.notes).toEqual([]);
});
it('shows every role once the game is over', () => { expect(over.people.every(p => p.role)).toBe(true); });
```

- [ ] **Step 2:** `npx vitest run src/engine/phone.test.ts`. Expected: FAIL, functions missing.
- [ ] **Step 3:** Implement the interfaces above.
- [ ] **Step 4:** `npm test && npx tsc --noEmit`. Expected: all pass, including the original 70.
- [ ] **Step 5:** Commit "Work out what each player may see on a phone".

### Task 2: Turns, suggestions and secrecy

**Files:** Modify `src/engine/phone.ts`, `src/engine/phone.test.ts`.

**Interfaces — consumes** Task 1. **Produces:**

```ts
export interface Ask {
  turn: string; kind: 'pick' | 'vote'; decoy: boolean; heading: string; small: string;
  from: string[]; blocked: Record<string, string>; grey: boolean;
  min: number; max: number; bonus: { id: string; extra: number } | null;
  groups: Record<string, string>;      // at most one chosen per group (the Witch's heal and poison)
  pass: string | null; sent: string[] | null;
}
export const turnKey = (t: Table, ph: PhoneState) => string;  // `${t.actions.length}.${ph.round}`
export function actors(t: Table, ph: PhoneState): string[];    // players with a real question or information now
export function accept(t: Table, ph: PhoneState, id: string, c: Choice): PhoneState | null; // null: late, or not allowed
export interface Suggestion { state: 'none' | 'waiting' | 'split' | 'ready'; action: Action | null; picks: { id: string; ids: string[] }[]; done: number; of: number }
export function suggest(t: Table, ph: PhoneState, joined: string[]): Suggestion;
```

Behavior:
- `pick` headings: "Choose a player" or "Choose two players", from the step's count. `from` is every living player.
- **Closed:** only `actors` get an `ask`; `grey: true`; `pass` only where the role may pass ("Not tonight"; pack: "No victim"; Witch: "No potion"; Hunter: "Hold fire").
- **Everyone:** every living player gets one at every step except `note`; `grey: false`; `pass: 'Nobody'` always. A role that must choose has `min` above 0, and the phone explains when Nobody is tapped. Decoy `small` is "Who do you suspect?", with the step's `max` and no `bonus`.
- In Everyone, an actor in a `show` step gets the information in `small`, followed by "Who do you suspect?", and `decoy: true`.
- In Closed, an actor in a `show` step gets no `ask`; `line` holds the information.
- **Witch:** `max` 2. Dying players are group `heal` unless it is used (then blocked: "Ben is already dying."); everyone else is group `poison` unless used (then blocked: "The deadly potion is used up."). `small`: "Dying tonight: Ben. Tap them to heal, or someone else to poison." or "Nobody is dying tonight. You may poison someone."
- **Pack:** `small` lists packmates' choices: "Your pack: Ben chose Dee, Cy hasn't chosen." The Cub is `bonus` with `extra: 2`. Ready when all living werewolves in `joined` sent the same set; an empty set counts.
- **Questions (`small`):** Cupid "Who will fall in love?"; Bodyguard "Who will you protect?"; pack "Who is your victim?" before the list; Seer "Who do you want to check?"; Sorceress "Who might be the Seer?"; P.I. "Who do you want to investigate? The answer covers their neighbors too."; Spellcaster "Who will be silent tomorrow?"; Old Hag "Who must leave tomorrow?"; Cult Leader "Who joins your cult?"
- **Pause:** `ask` is null. `read` is the new note for an actor who got an answer. In Everyone, everyone else living gets "Nothing new tonight. Keep watching the others." In Closed, everyone else gets null.
- **Vote (`thumbs`):** only while `voting`; `kind: 'vote'`; Execute sends `[target]`, Spare sends `[]`. Village Idiot and Pacifist have the wrong side in `blocked` (keys `yes`/`no`): "That isn't open to you. Check your card." The away player gets no ask.
- **Vote (`pointing`):** a `pick` while `voting`, `max` 1, self blocked: "Choose someone else." `suggest` builds the tally, counting the Mayor twice.
- **Hunter:** a `pick` for `g.hunters[0]` at dawn or dusk, once not paused.
- **Result:** at `dusk`, `line` is the outcome, then "Voted to execute: Ana and Cy." using effective votes (Idiot always, Pacifist never). Never a number.
- `accept` rejects an old `turn`, a player with no `ask`, blocked or repeated players, the wrong count, or two in one group. It accepts `ids: null` only for decoys.

- [ ] **Step 1: Write failing tests:**

```ts
it.each(['closed', 'everyone'] as const)('never leaks a role in %s', style => {
  // 300 seeded random games: every reveal rule, 6–20 players, choices made through accept() and suggest().
  // At every moment, for every player, remove their own card and ask, then:
  expect(JSON.stringify(rest(v))).not.toMatch(ROLE_NAMES_NOT_YET_REVEALED);
});
it('gives a Villager the same screen whoever holds the other roles', () => {
  // Same seats, others' roles shuffled, every step of night one, both styles. Skip if the Villager is a Lover.
  expect(villagerView(gameA)).toEqual(villagerView(gameB));
});
it('makes real and decoy screens match when everyone taps', () => {
  // Every step of every role:
  expect(shape(actor)).toEqual(shape(decoy)); // heading, from, grey, max, pass, read !== null
});
it('lets the pack agree, including on nobody', () => {
  expect(states).toEqual(['waiting', 'split', 'ready']);
  expect(nobody.action).toEqual({ t: 'pick', ids: [] });
});
it('turns the Witch’s taps into heal and poison', () => {
  expect(suggest(...).action).toEqual({ t: 'witch', heal: dying, poison: other });
});
it('gives the answer only after the narrator confirms', () => { expect([before.read, during.read]).toEqual([null, 'Night 1: P1 is a werewolf.']); });
it('ignores a choice made before an undo', () => { expect(accept(t, { ...ph, round: 1 }, id, old)).toBeNull(); });
it('updates the card after a narrator fix', () => { expect(fixed.card.role).toBe('hunter'); });
it('locks the Idiot and Pacifist, and hides the Mayor', () => {
  expect(idiot.ask!.blocked.no).toBe('That isn’t open to you. Check your card.');
  expect(dusk.line).toContain('Voted to execute:'); expect(dusk.line).not.toMatch(/\d/); // names here are letters
});
```

- [ ] **Step 2:** Run the file. Expected: FAIL on every new test.
- [ ] **Step 3:** Implement the behavior above.
- [ ] **Step 4:** `npm test && npx tsc --noEmit`. Expected: pass, with the whole suite under about a minute.
- [ ] **Step 5:** Commit "Let phones take a turn without giving anyone away".

### Task 3: The room

**Files:** Create `src/wire.ts`, `server/room.ts`, `server/room.test.ts`.

**Interfaces — produces:**

```ts
// src/wire.ts
export const WIRE = 1;
export interface Name { id: string; name: string; color: string }
export type FromHost =
  | { t: 'open'; wire: number; secret: string; code: string; names: Name[]; claims: Record<string, string>; dealt: boolean }
  | { t: 'names'; names: Name[]; dealt: boolean } | { t: 'views'; views: Record<string, PhoneView> }
  | { t: 'free'; id: string } | { t: 'let'; ask: string; ok: boolean } | { t: 'close' };
export type ToHost =
  | { t: 'opened'; room: string } | { t: 'claims'; claims: Record<string, string>; online: string[] }
  | { t: 'asking'; ask: string; id: string } | { t: 'gone'; ask: string } | { t: 'seen'; id: string }
  | { t: 'choice'; id: string; choice: Choice } | { t: 'replaced' } | { t: 'error'; why: string };
export type FromPhone =
  | { t: 'join'; wire: number; room: string; token: string } | { t: 'claim'; id: string } | { t: 'release' }
  | { t: 'seen' } | { t: 'choice'; choice: Choice };
export type ToPhone =
  | { t: 'names'; names: (Name & { taken: boolean })[] } | { t: 'asking'; name: string } | { t: 'refused' }
  | { t: 'mine'; id: string; name: string; dealt: boolean } | { t: 'view'; view: PhoneView }
  | { t: 'away' } | { t: 'closed' } | { t: 'error'; why: string };
// server/room.ts
export interface Sock { send(text: string): void; close(code?: number, why?: string): void }
export class Rooms {
  constructor(codes: Codes, now?: () => number);
  connect(s: Sock): { message(text: string): void; closed(): void };
  sweep(): void; // call every 30 seconds
}
```

Behavior:
- Room id is the first 32 hex characters of SHA-256 of `secret` (secret: 64 hex). A claim's fingerprint is the full SHA-256 of the phone's token (32+ hex).
- `open` needs the narrator passcode, under the same rules as `server/api.ts`; export and share that check. After 10 wrong codes within 60 s, every `open` is refused for 60 s: "Too many tries. Wait a minute, then try again."
- A phone joining a room that isn't open gets `away` and is kept for 2 minutes, then closed. When the laptop opens it, the phone is placed automatically.
- A known fingerprint goes straight to `mine`. Before the deal, `claim` works at once and `release` is allowed. After it, `claim` sends `asking` to both sides, and `release` is ignored.
- One name per phone, one phone per name. A second tab with the same token replaces the first.
- `views` are forwarded only to each name's own phone, and only when that view changed since its last send. The latest view is resent on rejoin.
- A second `open` for the same room makes it the host. The old one gets `replaced`, is closed, and doesn't reconnect.
- Limits: 10 rooms, 40 phones per room, 512 KB per host message, 4 KB per phone message, 20 phone messages per 10 s. Over a limit: `error`, then close. Bad JSON or fields: the same. An old `wire`: `error` "Refresh this page to update it."
- `sweep` applies the 15 and 60 minute rules, sending `closed`.

- [ ] **Step 1: Write failing tests** with fake sockets that record messages, and a fake clock. One test each: rejects the group passcode and wrong codes; slows guessing at the 11th; a second claim of one name is told it is taken; a rejoining phone gets its name and latest view; no phone ever receives a view with another's `me` (assert over every recorded message); an unchanged view isn't resent; claiming after the deal waits for `let`; a fresh `Rooms` (a restart) restores claims from `open`; a wrong secret can't open an existing room id; a newer host replaces the older; 15 and 60 minute closing; oversize and malformed messages.
- [ ] **Step 2:** `npx vitest run server/room.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `wire.ts` and `room.ts`.
- [ ] **Step 4:** `npm test && npx tsc --noEmit`. Expected: pass.
- [ ] **Step 5:** Commit "Add the room that connects phones to the laptop".

### Task 4: Running the room locally and on Netlify

**Files:** Create `netlify/server/index.ts`, `src/live.ts`, `src/live.test.ts`, `server/dev.test.ts`. Modify `server/dev.ts`, `netlify.toml`, `package.json`, `tsconfig.json` (include `netlify/server`).

**Interfaces — consumes** `Rooms`. **Produces:**

```ts
// src/live.ts
export type LiveState = 'connecting' | 'open' | 'lost';
export function live<In, Out>(on: { open(): void; message(m: In): void; state(s: LiveState): void }, make?: () => WebSocket): { send(m: Out): boolean; stop(): void };
```

- `live` connects to `/api/room` on the page's own host, retries after 0.5 s doubling to 5 s with random spread, and retries at once on `online` or when the page becomes visible. `send` returns false when not open.
- Netlify entry: `config = { path: '/api/room', scale: { max: 1 }, size: 'small' }`. Refuse with 403 when `Origin` is present and its host differs from the request's. Use `upgradeWebSocket(req, { idleTimeout: 30 })`, sweep every 30 s, and in `onShutdown` close every socket with 1012. Answer 426 to anything that isn't a WebSocket.
- `server/dev.ts`: handle `upgrade` for `/api/room` only, using `ws` with `noServer`, on both dev and preview. Leave Vite's own socket alone.
- `netlify.toml`: `NODE_VERSION = "24"`, and add `connect-src 'self'` to the policy.

- [ ] **Step 1: Write failing tests.** `live.test.ts` with fake timers: retries at 0.5, 1, 2, 4, 5, 5 s (random fixed); `stop` ends retries. `server/dev.test.ts`: start a Vite dev server on a free port, open a real socket, send `open` with practice codes, expect `opened`; a foreign `Origin` is refused.
- [ ] **Step 2:** Run both. Expected: FAIL.
- [ ] **Step 3:** `npm i -E @netlify/server@0.2.4 uqr && npm i -D ws @types/ws`, then implement.
- [ ] **Step 4:** `npm test && npm run build`. Expected: pass.
- [ ] **Step 5:** Commit "Run the room locally and on Netlify".

### Task 5: Setup, joining and dealing

**Files:** Create `src/ui/room.ts`, `src/ui/room.test.ts`, `src/ui/Lobby.tsx`, `src/phone/Phone.tsx`, `src/phone/phone.css`. Modify `src/ui/store.ts`, `src/ui/Setup.tsx`, `src/ui/Reveal.tsx`, `src/main.tsx`, `src/engine/history.ts` (backup keeps villages' `phones`), `src/style.css`.

**Interfaces — consumes** Tasks 1–4. **Produces:**

```ts
// store.ts
interface Setup { /* existing */ phones?: { on: boolean; night: NightStyle } }  // missing means off
interface Saved { /* existing */ phones?: true }
// room.ts — saved as `mk-room`
export interface RoomSave { secret: string; code: string; claims: Record<string, string>; seen: string[]; play: PhoneState }
export interface RoomLink {
  state: LiveState | 'off' | 'replaced'; error: string; link: string; claims: Record<string, string>; online: string[]; seen: string[];
  asking: { ask: string; id: string }[]; play: PhoneState;
  open(code: string): void; close(): void; free(id: string): void; answer(ask: string, ok: boolean): void;
  setPlay(f: (p: PhoneState) => PhoneState): void;
}
export function useRoom(names: Name[], game: { config: Config; actions: Action[]; started: boolean } | null): RoomLink;
```

- Rules tab: `Pick` "Player phones" Off/On. When On, `Pick` "At night" with "Eyes closed" and "Everyone taps", and "During night one" is removed. Choosing On while it was selected switches to dealing at random. The button reads "Open the room".
- The passcode comes from `mk-group` when `narrator` is true; otherwise Lobby asks for it.
- Lobby: QR code (from `uqr`'s matrix, drawn as React SVG with a white margin), Copy link, names with joined marks and a Free button, "Let in" / "No" for requests, "Deal the roles", "Back to setup". In Everyone taps, dealing waits: "Waiting for Cy to join." In Closed, missing players are listed but don't block.
- On `localhost` or `127.0.0.1`, Lobby says "Phones can't open this address. Open Moonkeeper at your computer's network address instead."
- Views are sent only after the deal. `Reveal` marks players who have looked on their phone as "Has seen it".
- `main.tsx`: `#play=<32 hex>` loads `Phone` with `React.lazy` and nothing of the narrator's app. The phone's token lives in `mk-phone-<room>`.
- Phone before the deal: list of names, "That's not me", "Waiting for the narrator to deal". It also handles asking, refused, away and closed ("The room is closed." with a Try again button; no automatic retry).
- New game keeps the room and claims for seats that still exist. Choices reset.

- [ ] **Step 1: Write failing tests** in `room.test.ts` for the pure parts, kept as exported functions: `readRoom(raw: unknown): RoomSave | null` restores claims, choices, pause and voting after a refresh and rejects damaged data; `keepClaims(claims, names)` drops removed seats. In `history.test.ts`: a backup village keeps `phones`, and one without it still loads.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test && npm run build`. Then with `npm run dev`, join two phone-sized windows and deal: each shows only its own card. Take screenshots of Rules, Lobby and the phone.
- [ ] **Step 5:** Commit "Let players join by QR code and get their card".

### Task 6: The phone during a game

**Files:** Create `src/phone/Card.tsx`, `src/phone/Turn.tsx`, `src/phone/turn.ts`, `src/phone/turn.test.ts`. Modify `src/phone/Phone.tsx`, `src/phone/phone.css`.

**Interfaces — consumes** `PhoneView`, `Ask`. **Produces:**

```ts
// turn.ts: tapping rules, with no screen code
export function tap(a: Ask, chosen: string[], id: string): { chosen: string[]; why: string | null };
export function ready(a: Ask, chosen: string[], passed: boolean): { ok: boolean; why: string | null };
```

- `Card`: "Hold to see your card", 1000 ms, same release rules as `Reveal` (pointer up, cancel, blur, key up, page hidden).
- `Turn`: heading, small text in a fixed-height area so its length can't be seen from afar, grid, pass button, Confirm. After sending: "Sent. You can change it until the narrator moves on." Decoys send `ids: null`; the names never leave the phone.
- `read` uses one "Hold to read" panel with the same behavior as `Card`.
- A choice not yet sent is kept through a reconnect if `turn` is unchanged, and dropped if it changed. A choice tapped while offline is sent on reconnect.
- Night colors: background `#171029` or darker, no large light areas. Hold the screen awake while `scene` is not `over`, ignoring failure.
- Works from 320 px wide, with 30 names, by keyboard, and with reduced motion.

- [ ] **Step 1: Write failing tests** in `turn.test.ts`: tapping past `max` replaces the oldest; choosing the Cub raises the limit by 2, and removing it trims back; one per Witch group; a blocked name returns its reason and stays unchosen; Nobody with `min` 1 gives "You need to choose someone."; Nobody clears names.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test && npm run build`. Check screenshots at 320 px and 390 px for: asleep, called, decoy, Witch, vote, result, out, over.
- [ ] **Step 5:** Commit "Let players take their turn on the phone".

### Task 7: The laptop during a game

**Files:** Create `src/ui/PhoneBar.tsx`. Modify `src/ui/Play.tsx`, `src/ui/Stage.tsx`, `src/main.tsx`, `src/engine/script.ts`, `src/engine/phone.ts`, `src/engine/phone.test.ts`, `src/style.css`.

**Interfaces — consumes** `RoomLink`, `suggest`, `table`. **Produces:**

```ts
// script.ts
export function phoneScript(g: Game, s: Step, style: NightStyle): Script;
export const phoneNightfall: (g: Game, style: NightStyle) => string;
export const phoneSunrise: (g: Game, style: NightStyle) => string;
// phone.ts: the only text about phones the laptop may show
export function status(s: Suggestion, style: NightStyle, hidden: boolean, nameOf: (id: string) => string): string;
```

- Lines, Closed: "Seer, open your eyes and look at your phone." / then "Seer, close your eyes." Everyone: "Seer, it's your turn. Everyone, choose on your phones." / then "Everyone, hold to read your phone." In Everyone, nightfall ends "Everyone, eyes on your own phone." and sunrise ends "Everyone, look up."
- `status`: "Waiting for a choice", "The choice is in", "7 of 9 done". A split with roles shown lists names ("Ben chose Dee, Cy chose Eli"); hidden: "The pack hasn't agreed yet".
- With roles shown, a suggestion fills `picked`, `heal`, `healAt` or `counts`. With roles hidden it is kept out of the seats and marks, and Confirm applies it directly. Anything the narrator taps themselves wins over the phones.
- Confirm sets `paused: true` after any night step. While paused, the card shows the closing line and **Next**, and only Next, Undo and the tools work. Next clears the pause.
- Undo clears `paused`, `voting` and `choices`, and adds 1 to `round`. A tie when pointing clears `choices` and adds 1 to `round`.
- **Open voting** appears after an accusation, or during the day for `pointing`. Then "5 of 8 have voted" and, when hidden, **Close the vote**. No total or Execute/Spare label while hidden.
- `PhoneBar`: connection banner ("Phones are disconnected. You can keep tapping for players."), requests to join, a night-style switch usable between turns, Close the room. Seats show a small phone mark for connected phones.
- The `replaced` state says "Moonkeeper is open in another tab, which now has the phones."

- [ ] **Step 1: Write failing tests:** `phoneScript` never contains "point", "tap", "raise" or "thumb", for every role and both styles, and in Everyone never "open your eyes" or "close your eyes"; `status` when hidden contains no player name or total, for every state.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test && npm run build`. Play one game by hand in the browser in each style.
- [ ] **Step 5:** Commit "Show phone choices on the laptop and confirm them".

### Task 8: Whole games in a browser, and the README

**Files:** Create `e2e/phones.mjs`. Modify `package.json` (`"e2e": "node e2e/phones.mjs"`), `README.md`.

- [ ] **Step 1:** Write `e2e/phones.mjs` using installed Chrome. It starts its own preview on a free port with practice passcodes and a temporary `MOONKEEPER_DATA`, and stops only what it started. Run these in parallel, aiming for about a minute in total:
  - a full game per style, one laptop and 6 phones, to an ending
  - the same with pointing votes, and one player without a phone
  - drop the network for the laptop, then a phone, mid-turn; both recover and the choice survives
  - refresh the laptop during a pause and an open vote
  - hidden roles: the laptop page has no chosen name highlighted and no vote total
  - phones off: no WebSocket is opened, and a game still finishes
  - every phone's received messages contain no other player's role before it is revealed
  - no console errors or sideways scrolling at 320 px
- [ ] **Step 2:** `npm run e2e`. Fix what it finds, adding a unit test first where the fault is in logic. Expected: every check passes.
- [ ] **Step 3:** README: how phones work, trying it on real phones with `npm run dev -- --host`, and Netlify notes (Node 24, both passcodes available to Functions, one server per project, credits).
- [ ] **Step 4:** `npm test && npm run build && npm run e2e`. Expected: pass. Commit "Check whole phone games in a browser".

### Task 9: Real Netlify and real phones (with the user)

- [ ] **Step 1:** Ask before pushing the `player-phones` branch. The user chooses which branch Netlify deploys.
- [ ] **Step 2:** Tell the user what to check: branch deploys are on, and both passcodes are set for that deploy and available to Functions. A branch deploy starts with an empty shared history, because `netlify/functions/history.ts` gives only production the real one.
- [ ] **Step 3:** With the address, check that the room opens, the security headers allow the live connection in Chrome and Safari, a phone reconnects after 30 minutes, and the server stops after everyone leaves.
- [ ] **Step 4:** The user plays a short game with real phones. Fix what comes up, test first.
