export type RoleId =
  | 'villager' | 'seer' | 'apprentice' | 'witch' | 'bodyguard' | 'hunter' | 'pi' | 'prince' | 'tough' | 'diseased'
  | 'mason' | 'mayor' | 'idiot' | 'spellcaster' | 'hag' | 'lycan' | 'pacifist' | 'cupid'
  | 'werewolf' | 'cub' | 'lonewolf' | 'minion' | 'sorceress'
  | 'cursed' | 'cultleader' | 'tanner';

export type Team = 'village' | 'wolves' | 'other';

export interface Role {
  name: string;
  plural?: string;
  value: number;
  team: Team;
  /** When the narrator calls this card. */
  wakes: 'never' | 'first' | 'every';
  max: number;
  ability: string;
  tip?: string;
}

/** Balance values follow the Ultimate Edition rulebook text: plus helps the village, minus helps the wolves. */
export const ROLES: Record<RoleId, Role> = {
  villager: { name: 'Villager', plural: 'Villagers', value: 1, team: 'village', wakes: 'never', max: 40, ability: 'No special power. Finds werewolves by talking, watching and voting.' },
  seer: { name: 'Seer', value: 7, team: 'village', wakes: 'every', max: 1, ability: 'Each night, picks a player and learns whether they are a werewolf.', tip: 'The Lycan looks like a werewolf. The Minion and Sorceress do not.' },
  apprentice: { name: 'Apprentice Seer', value: 4, team: 'village', wakes: 'every', max: 1, ability: 'Takes over as the Seer if the Seer dies.', tip: 'With no Seer in the game, the Apprentice starts checking on night 2.' },
  witch: { name: 'Witch', value: 4, team: 'village', wakes: 'every', max: 1, ability: 'Has one healing potion and one deadly potion for the whole game. Both can be used on the same night.' },
  bodyguard: { name: 'Bodyguard', value: 3, team: 'village', wakes: 'every', max: 1, ability: 'Protects one player each night, but never the same player two nights in a row.' },
  hunter: { name: 'Hunter', value: 3, team: 'village', wakes: 'never', max: 1, ability: 'When the Hunter dies, they may immediately take another player with them.', tip: 'If the Hunter dies at night, they choose in the morning.' },
  pi: { name: 'P.I.', value: 3, team: 'village', wakes: 'every', max: 1, ability: 'Once per game, picks a player and learns whether that player or either neighbor is a werewolf.' },
  prince: { name: 'Prince', value: 3, team: 'village', wakes: 'never', max: 1, ability: 'If voted out, reveals the card and survives. The village then goes to sleep.' },
  tough: { name: 'Tough Guy', value: 3, team: 'village', wakes: 'never', max: 1, ability: 'If the wolves attack, the Tough Guy holds on and dies one night later.' },
  diseased: { name: 'Diseased', value: 3, team: 'village', wakes: 'never', max: 1, ability: 'If the wolves eat the Diseased, they are too sick to eat anyone the next night.' },
  mason: { name: 'Mason', plural: 'Masons', value: 2, team: 'village', wakes: 'first', max: 3, ability: 'Masons meet each other on the first night, so they know who to trust.' },
  mayor: { name: 'Mayor', value: 2, team: 'village', wakes: 'never', max: 1, ability: 'Their vote secretly counts twice.' },
  idiot: { name: 'Village Idiot', value: 2, team: 'village', wakes: 'never', max: 1, ability: 'Must always vote to execute.' },
  spellcaster: { name: 'Spellcaster', value: 1, team: 'village', wakes: 'every', max: 1, ability: 'Each night, may silence a player for the next day. Never the same player twice in a game.', tip: 'A silenced player can still vote and use gestures.' },
  hag: { name: 'Old Hag', value: 1, team: 'village', wakes: 'every', max: 1, ability: 'Each night, sends another player away for the next day. That player cannot talk, vote or be killed that day.' },
  lycan: { name: 'Lycan', value: -1, team: 'village', wakes: 'never', max: 1, ability: 'A harmless villager who looks like a werewolf to the Seer.' },
  pacifist: { name: 'Pacifist', value: -2, team: 'village', wakes: 'never', max: 1, ability: 'Must always vote to spare.' },
  cupid: { name: 'Cupid', value: -3, team: 'village', wakes: 'first', max: 1, ability: 'On the first night, links two Lovers. If one dies, the other dies of grief.', tip: 'Lovers from opposite teams win only if they are the last two alive.' },
  werewolf: { name: 'Werewolf', plural: 'Werewolves', value: -6, team: 'wolves', wakes: 'every', max: 12, ability: 'Wakes with the pack each night and agrees on one victim.' },
  cub: { name: 'Wolf Cub', value: -8, team: 'wolves', wakes: 'every', max: 1, ability: 'Hunts with the pack. If the Cub dies, the pack takes two victims the next night.', tip: 'The pack may eat the Cub to take two more victims that same night.' },
  lonewolf: { name: 'Lone Wolf', value: -5, team: 'other', wakes: 'every', max: 1, ability: 'Hunts with the pack, but wins only as the last player alive, or with just one non-werewolf left.' },
  minion: { name: 'Minion', value: -6, team: 'wolves', wakes: 'first', max: 1, ability: 'On the werewolf team and knows who they are, but looks innocent to the Seer.' },
  sorceress: { name: 'Sorceress', value: -3, team: 'wolves', wakes: 'every', max: 1, ability: 'On the werewolf team. Each night, picks a player and learns whether they are the Seer.' },
  cursed: { name: 'Cursed', value: -3, team: 'village', wakes: 'every', max: 1, ability: 'Starts as a villager. If the wolves attack, the Cursed becomes a werewolf instead of dying.' },
  cultleader: { name: 'Cult Leader', value: 1, team: 'other', wakes: 'every', max: 1, ability: 'Recruits a player each night. Wins if every survivor at the end is in the cult.' },
  tanner: { name: 'Tanner', value: 1, team: 'other', wakes: 'never', max: 1, ability: 'Hates the job so much that they win by dying.' },
};

export const ROLE_IDS = Object.keys(ROLES) as RoleId[];
export const PACK: RoleId[] = ['werewolf', 'cub', 'lonewolf'];
