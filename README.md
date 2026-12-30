# Moonkeeper

A private screen for the narrator of a werewolf party game. It says who to wake next, remembers every choice, blocks illegal moves and works out who dies. Players can use real cards, or come up to the screen one at a time to see their role.

## Run it

```sh
npm install
npm run dev      # then open the address it prints
npm test         # rules tests, including 1,000 simulated games
npm run e2e      # whole games with six phones in Chrome
npm run build    # production build in dist/, works offline once opened
```

## Where things are

- `src/engine/` holds the rules, with no screen code. `game.ts` runs a game from a list of actions, so undo is just replaying one fewer.
- `src/engine/script.ts` holds everything the narrator reads aloud.
- `src/art/characters.ts` draws all 26 characters in code.
- `src/ui/` holds the screens. The game in progress and saved villages are in localStorage; finished games are in IndexedDB. Both stay in this browser unless you join a group.
- `src/engine/history.ts` turns finished games into records, replays, stats and backup files. Backup files are checked field by field, because they can come from anyone.

## Group history online

Finished games can be shared with a group that has one passcode. Anyone with the passcode can browse and add games. A separate narrator passcode also deletes and restores them; enter it in the same place. A share link opens one game without the passcode.

- `server/api.ts` is the whole server. `netlify/functions/history.ts` runs it on Netlify and stores games in Netlify Blobs.
- `src/ui/sync.ts` keeps each device in line with the group, and the app still works offline.
- To try it on your computer: `MOONKEEPER_PASSCODE='pick a passcode' MOONKEEPER_NARRATOR_PASSCODE='pick another' npm run dev`. Those games stay in `.netlify/history`.

To put it on Netlify: import this repository, add two environment variables, `MOONKEEPER_PASSCODE` for players and `MOONKEEPER_NARRATOR_PASSCODE` for you, then deploy. Each needs 8 characters or more (a few random words is best) and they must differ. Without the second one, nobody can delete shared games. `netlify.toml` has the other settings. Changing a passcode means everyone has to enter the new one, and a deploy is needed for it to take effect.

## Player phones

Turn on **Player phones** under Rules, and players see their card and choose on their own phones. The narrator still runs everything: a choice only counts once it's confirmed on the narrator's screen. With phones off, nothing changes and the app works offline.

- **Eyes closed** lights up only the phone of the role being called. **Everyone taps** gives every phone the same-looking screen, so nobody has to close their eyes.
- `src/engine/phone.ts` decides what each phone may show. It's the only place that does, and its tests play hundreds of random games looking for leaks.
- `server/room.ts` passes each phone its own view and nothing else. It keeps everything in memory and never saves or logs a role. The narrator's device has the only copy of the game, so a restart loses nothing.
- `src/ui/room.ts` is the narrator's end, and `src/phone/` is the players' screens.

To try it with real phones on your wifi: `MOONKEEPER_PASSCODE='pick a passcode' MOONKEEPER_NARRATOR_PASSCODE='pick another' npm run dev -- --host`, then open the network address it prints, not `localhost`.

### Putting phones on Render

Phones need a server that stays connected, so this version runs on Render. `render.yaml` has the settings and `server/start.ts` is what runs: the app's files, the room, and a pass-through to the main site's shared history.

In Render, choose **New > Blueprint**, pick this repository and the `player-phones` branch, then fill in:

- `MOONKEEPER_PASSCODE` and `MOONKEEPER_NARRATOR_PASSCODE`: the same two as the main site.
- `MOONKEEPER_HISTORY`: the main site's address. Leave it empty to keep games only on each device.

A free server sleeps after 15 quiet minutes and takes about a minute to wake, so open the site before players arrive. While a room is open, the narrator's device checks in every 4 minutes to keep it awake. Rooms close after 15 minutes without the narrator, or an hour of nothing happening.

## Rules choices

Based on an online text of the Ultimate Werewolf: Ultimate Edition rulebook. Where it is silent:

- Night deaths all land at dawn, so a Seer attacked tonight still gets tonight's check.
- Night one calls silent roles first, then Cupid, Lovers and Masons. The Minion wakes after the werewolves have been found.
- The Bodyguard also stops poison. A protected Cursed does not turn, and the Witch cannot undo a turning.
- A Lover who is away with the Old Hag dies of grief the next dawn.
- When werewolves equal everyone else, the narrator decides whether to call it.

## Setup limits

- The pack (Werewolves, Wolf Cub and Lone Wolf together) is at most a third of the players.
- Roles never outnumber seats. At a full table a new role replaces a villager.
- Blank or repeated player names must be fixed before the game starts.

This is an unofficial fan-made helper with original art. It is not affiliated with Bézier Games.
