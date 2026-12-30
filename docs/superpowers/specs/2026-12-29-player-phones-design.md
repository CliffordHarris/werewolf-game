# Player phones: design

Branch: `player-phones`. Status: approved December 29, 2026. This work stays off `main`; the user deploys it from another branch.

Items marked *(my call)* were filled in by Claude, not asked for. Everything else came from the conversation.

## Why

Players should be able to see their own card and what it does on their phone, and use their power there. The narrator still runs the game: night, day, votes, and every move forward happen on the laptop. This should mean less pointing and whispering, and nobody forgetting what their role does.

## Goals

- Each player's phone shows their card, what it does, and what they have privately learned.
- When their role is called, they choose on the phone. The narrator sees it and confirms.
- Voting happens on phones, and the result appears for everyone at once.
- Two night styles, chosen during setup: **Eyes closed** (default) and **Everyone taps**.
- Nobody can learn another player's secrets from their phone, even by inspecting what it receives.
- If phones or the internet fail, the narrator can finish the game by tapping, as today.

## Not included

- Playing without a narrator, or phones moving the game forward.
- Accusing from a phone. People accuse out loud and the narrator taps it in.
- Chat, sounds or vibration on phones. Any of these could give a player away at night.
- A countdown on phones, a list of the roles in the game, or letting dead players see all the roles.
- Playing remotely. Everyone is in one room.
- A short code to type. Players scan the QR code or open a copied link.

It fails if a phone gives away a role, if the narrator has to manage phones instead of telling the story, or if games without phones change in any way.

## Approaches considered

| | For | Against |
|---|---|---|
| **Netlify Server, live connection (chosen)** | Near-instant; about 3 credits per hour of play; same site as today | Early Access until January 7, 2027, so details may change |
| Netlify Functions, checking every 2 seconds | Same kind of code as today's history | Slower; an estimated 10–16 credits per hour for 12 players |
| Fly.io or Render, live connection | Established; Render has a free plan | A second service to run; free Render sleeps when idle |

The user chose Netlify Server. The room code must not depend on Netlify beyond one small entry file, so it can move to Render or Fly later.

## Setup on the laptop

Under **Rules**, a new setting: **Player phones: Off / On**. Off is the default, and with it off nothing about the app changes, including playing offline.

When On:

- **At night: Eyes closed / Everyone taps.** Eyes closed is the default.
- Roles are either dealt at random or entered by the narrator. "During night one" is unavailable, because phones need every role before the game starts. Entered roles must cover every seat.
- Opening a room needs the narrator passcode, so strangers can't use up the site's credits *(my call)*. If this laptop has already joined the group as narrator, it isn't asked again.

These settings are saved with the setup and with saved villages. They are not part of the engine's `Options`, so past games and backups keep their format. Older saved setups count as Off.

## Joining

1. The narrator presses **Open the room**. The laptop shows a large QR code, a **Copy link** button, and the list of players.
2. A player scans it, sees the names, and taps theirs. Their name lights up on the laptop.
3. Each name belongs to the first phone that takes it. Before the deal, a player can tap **That's not me**, and the narrator can free any name.
4. The narrator presses **Deal the roles**. Nobody's card exists on any phone before this.
5. Phones show the hidden card. The laptop's existing "Show the roles" screen marks who has looked. Anyone without a phone holds their name on the laptop, as today.
6. **Begin night one** starts the game with roles hidden on the laptop, as today's dealing does.

After the deal, a phone asking for a name needs the narrator to press **Let in** on the laptop. Otherwise anyone could take a freed name and see its card *(my call)*. A phone that refreshes or loses signal returns to its own name without asking.

After a game, the room stays open and players keep their names for the next one *(my call)*. **Close the room** ends it. It also closes after 15 minutes without the laptop or 60 minutes without any activity, so forgotten phones don't use credits.

## The phone

Always present: the player's name, and **Hold to see your card**. Holding for 1 second shows the character, role name, side, ability and private notes. Letting go hides it. Nothing secret is on screen otherwise, except during that player's own turn.

```
 Eyes closed, not called      Eyes closed, called         Vote
┌──────────────────┐        ┌──────────────────┐        ┌──────────────────┐
│ Ana              │        │ Ana              │        │ Ana              │
│                  │        │ Choose a player  │        │ Ben stands       │
│     Night 2      │        │ Who do you want  │        │ accused          │
│                  │        │ to check?        │        │                  │
│  Close your eyes │        │ [Ben ] [Cy  ]    │        │ [   Execute   ]  │
│  until you're    │        │ [Dee ] [Eli ]    │        │ [    Spare    ]  │
│  called.         │        │ [    Confirm   ] │        │                  │
│ [Hold: your card]│        │ [Hold: your card]│        │ [Hold: your card]│
└──────────────────┘        └──────────────────┘        └──────────────────┘
```

Same characters, fonts and comic style as the laptop. Night screens are dark so they don't light the room. The screen stays awake during a game where the phone allows it. The phone never makes a sound.

### One role's turn

1. The narrator calls the role. Its player chooses, and can change it until the narrator confirms.
2. The narrator presses **Confirm**. The choice is now final, apart from Undo.
3. The laptop pauses on that role with its closing line ("Seer, close your eyes") and a **Next** button. Only during this pause does an answer appear, behind **Hold to read** *(my call)*.
4. **Next** calls the next role.

The pause is needed because the engine moves to the next role as soon as a choice is applied, and the Seer needs time to read. It happens for every role, not only those with answers, so timing gives nothing away. It lives in the laptop's saved room state rather than the engine, and also covers the last role before dawn. Undo during the pause takes back the choice. Nobody gets an answer before Confirm, so nobody can check several players.

### Night choices

Rules come from the existing engine, so a choice that isn't allowed is refused with a reason. In Eyes closed it is also greyed out.

| Role | On their phone |
|---|---|
| Cupid | Chooses two players |
| Lovers | See each other's names |
| Masons | See each other's names |
| Bodyguard, Spellcaster, Old Hag, Cult Leader | Choose a player (Spellcaster may pass) |
| Werewolves | See the pack's names and each other's choices live. May choose "No victim" |
| Minion | Sees the werewolves' names |
| Cursed | Told whether they have turned |
| Witch | Sees who is dying. Taps that player to heal, another to poison, both, or neither |
| Seer, Sorceress, P.I. | Choose a player (P.I. may pass), then get the answer |
| Apprentice | Told they are now the Seer when first called |

- **The pack** agrees when every living werewolf with a phone has chosen the same victims, or all chose "No victim". On a two-victim night they may agree on one. "No victim" is different from not having chosen yet. Only then is it filled in on the laptop. Until then the narrator sees the split and can decide.
- Names only: the pack, Masons, Lovers and Minion are not told each other's exact roles *(my call)*. A packmate can't be chosen unless they are the Cub, as in the current rules.
- **Answers** need player wording. The narrator's text says "Really the Lycan", which must never reach a phone.
- Answers stay in that player's private notes, along with who their Lover, packmates, fellow Masons or cult members are.
- **Not told**, because the narrator doesn't tell them today: a wounded Tough Guy, a recruit to the cult, and a pack too sick to eat that is still being called.

### Everyone taps

Each time the narrator calls a role, every living player gets the same-looking screen: heading, grid of names, **Nobody**, Confirm. The called role gets its real question in small text; everyone else gets **"Who do you suspect?"** The number of choices matches the real one.

"Same-looking" means the same at a glance from the next seat. Only the small text may differ *(my calls)*:

- The grid shows every living player and never greys anyone out. A choice that isn't allowed is explained in the small text after a tap. Greyed-out packmates would show a neighbor the whole pack.
- The pack's live choices appear only in the small text. Every phone, not just the pack's, can change its choice until the narrator confirms, so a split pack can sort itself out unnoticed.
- The Witch's small text names who is dying. The Witch may choose up to two players, and so may everyone else during that turn.
- If the pack picks the Wolf Cub, extra choices are allowed without changing the screen.
- **Nobody** is on every screen. For a role that must choose, tapping it says so in the small text.

- When a role is only being told something (Lovers, Masons, the pack meeting, the Minion, the Cursed), they get that line plus the same suspect question.
- During the pause after the narrator confirms, all phones show the same **Hold to read** panel. The Seer's holds the answer; everyone else's holds a filler line.
- Suspect answers are never sent anywhere, saved or shown *(my call)*. The laptop is told only that the player is done.
- Roles called only as a pretence still give every phone a screen.
- Dead players get no task. That gives nothing away, since deaths take effect at dawn.
- This style needs every player to have a phone, because a player without one can't point secretly while others have their eyes open. **Deal the roles** waits until everyone has joined. If a phone dies mid-game, the narrator can switch to Eyes closed.

### Day

- **Dawn:** phones say "Listen to the narrator". Deaths appear only after **Start the day**, so phones don't spoil the story. The exception is the Hunter, who gets their shot at once, after the last role's pause.
- **Discussion:** who is alive, silenced or away, and what was revealed about the dead under the current reveal rule.
- **Accused:** the phone names the accused. The narrator presses **Open voting** after the defence, then players tap Execute or Spare and can change it until the narrator closes the vote. No answer counts as Spare, like not raising a hand.
- **Everyone points:** each player chooses one other player, and the laptop fills in the counts. A tie clears them for another vote.
- **Result:** all phones show the outcome and who voted to execute, like raised hands. They never show the total, because the Mayor's double vote would be exposed by the arithmetic.
- The Village Idiot and Pacifist see both buttons. The wrong one says "That isn't open to you. Check your card."
- **Hunter:** chooses a target or holds fire.
- **Out of the game:** says so, and keeps their card available.
- **The end:** who won, whether this player won, and everyone's role.

## The laptop during a game

The laptop stays in charge. A choice from a phone fills in the same selection the narrator would tap, and nothing happens until the narrator presses Confirm. They can change it, or tap for anyone.

- **With roles hidden, assume players can see the laptop** *(my call)*. It then shows only "The choice is in": no highlighted seats, no split pack, no live votes and no vote total, and the voting button says **Close the vote**. The narrator can confirm without looking, or press Show roles to check first. Games without phones keep today's display.
- Each seat shows whether its phone is connected.
- The card shows "Waiting for a choice", "The choice is in", or in Everyone taps, "7 of 9 done". With roles hidden, it never says who it is waiting for, except in Everyone taps, where everyone is being waited for.
- Lines to read aloud change with the style. For example, "Seer, open your eyes and look at your phone", or "Seer, it's your turn. Everyone, choose on your phones."
- Undo works as today and updates the phones. It can't make someone forget what they saw.
- If the connection drops, a banner says phones are disconnected and the narrator can keep tapping. It reconnects by itself.

## How it fits together

```
 Laptop: full game,  ──one screen per player──▶  Room  ──only their own──▶  Phone
 rules, confirms     ◀──choice + which player──        ◀────choice────────
```

- **The laptop is the only copy of the game.** After each change it works out what each player may see and sends one view per player.
- **The room is a relay kept in memory.** It knows which phone holds which name and passes on that phone's view only. It never writes roles to storage or logs. It holds no rules.
- **If the server restarts, nothing is lost.** The laptop reconnects and resends the claimed names and every view. Netlify closes connections after 30 minutes on Free and 2 hours on Pro, so reconnecting is routine and must be invisible.
- A phone receives a message only when its own view changes. In Eyes closed, other phones therefore receive nothing while a role is choosing.
- Each choice names the turn it was for. The laptop ignores late ones and checks every choice against the engine.

### Main pieces

| Piece | Job |
|---|---|
| `src/engine/phone.ts` | Pure functions: the view for one player, and turning phone choices into a suggested action. All secrecy rules live here |
| `server/room.ts` | The relay. Works with any socket that can send, receive and close |
| `netlify/server/index.ts` | Thin Netlify entry, limited to the path `/api/room`, with one instance at most |
| `server/dev.ts` | Runs the same room for `npm run dev` and `npm run preview`, reachable from real phones on the same wifi |
| `src/phone/` | The phone screens, loaded separately from the narrator's app |
| Laptop room code | Connection, saved room details, and additions to `Setup`, `Reveal` and `Play` |

### Safety

- The laptop makes a random secret for the room. The room's id is derived from it by the server, so only that laptop can reopen the room, even after a restart.
- The link is `/#play=<room id>`. The part after `#` never reaches server logs. The id is long and random.
- Each phone keeps its own random token. The room and laptop keep only a fingerprint of it.
- The passcode is sent in the first message, never in the address. Netlify documents no rate limit for Server, so the room itself refuses attempts for a minute after 10 wrong ones.
- Limits on rooms, phones per room, message size and message rate. Connections from other websites are refused.
- Names are shown as text only, never placed in the character drawings.
- The QR code is made on the laptop, not by an outside service.

### Netlify facts to build around

Read from Netlify's docs on December 29, 2026:

- One server per project, in `netlify/server/`. It needs Node 24, so `netlify.toml` moves up from 22.
- WebSockets use `upgradeWebSocket` from `@netlify/server`. A shutdown hook can close sockets politely.
- One running instance at a time on Free. Set the maximum to 1 on any plan, since a room lives in one instance's memory. Two can overlap briefly during an update; reconnecting covers this.
- It stops after 5 idle minutes and costs 3 credits per hour while running. Production updates cost 15 credits; preview deploys cost none.
- The security headers must allow the live connection. Check this in Safari as well as Chrome.

## Testing

Tests come first, as the user asked.

- **Secrecy:** play many random games and check every player's view at every moment against what that player is entitled to know. This is the most important test.
- **Everyone taps:** a role's screen and a decoy have the same heading, names, buttons and number of choices at every step.
- **Hidden laptop:** with phones on and roles hidden, the laptop shows no choice, live vote or total.
- **Rules:** each role's choices, pack agreement, votes including Mayor, Idiot and Pacifist, late choices, and undo.
- **Room:** claiming, freeing, letting in, wrong passcodes, restart and reconnect, and that no phone gets another's view.
- **Browser:** one laptop and several phone-sized windows play full games in both styles, including losing the connection midway. These scripts live in the repo.
- **No phones:** all current tests still pass, and a game with phones off opens no connection.
- **Real Netlify and real phones:** a preview deploy, before anything goes to `main`. This needs the user's site and passcodes.

## Order of work

1. Player views and secrecy tests
2. The room, running locally
3. Joining and dealing
4. Eyes closed, day and voting
5. Everyone taps
6. Preview deploy and a test with real phones

Nothing merges to `main`. The user deploys from another branch.

## Left to the builder

Message format, QR library, file layout inside `src/phone/`, exact limits, filler lines, and visual details within the existing style.
