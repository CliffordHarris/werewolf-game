# Moonkeeper

A private screen for the narrator of a werewolf party game. It says who to wake next, remembers every choice, blocks illegal moves and works out who dies. Players keep using real cards.

## Run it

```sh
npm install
npm run dev      # then open the address it prints
npm test         # rules tests, including 1,000 simulated games
npm run build    # production build in dist/, works offline once opened
```

## Where things are

- `src/engine/` holds the rules, with no screen code. `game.ts` runs a game from a list of actions, so undo is just replaying one fewer.
- `src/engine/script.ts` holds everything the narrator reads aloud.
- `src/art/characters.ts` draws all 26 characters in code.
- `src/ui/` holds the screens. The game in progress and saved villages are in localStorage; finished games are in IndexedDB. Both stay in this browser.
- `src/engine/history.ts` turns finished games into records, replays, stats and backup files. Backup files are checked field by field, because they can come from anyone.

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
