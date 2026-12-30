import { ROLES } from './roles.ts';
import { byId, holder, isWolf, seerActor, type Cause, type Game, type Step } from './game.ts';

export interface Script { title: string; say: string; then?: string; note: string }

const plural = (s: Step) => (s.count ?? 1) > 1;
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const who = (g: Game, ok: (p: Game['players'][number]) => boolean) => list(g.players.filter(p => p.alive && ok(p)).map(p => p.name));

/** What to read aloud, and a private note, for each night step. Never uses "he" or "she". */
export function script(g: Game, s: Step): Script {
  const name = s.role === 'pack' ? 'Werewolves' : s.role === 'lovers' ? 'Lovers' : ROLES[s.role].name;
  const close = `${name === 'Mason' ? 'Masons' : name}, close your eyes.`;
  if (s.kind === 'identify') {
    const label = plural(s) ? ROLES[s.role as 'mason'].plural ?? name : name;
    const inPack = s.role === 'cub' || s.role === 'lonewolf';
    const silent = s.role !== 'pack' && s.role !== 'lovers' && (ROLES[s.role].wakes === 'never' || s.role === 'apprentice');
    return {
      title: `Find the ${label}`,
      say: inPack ? `${name}, open your eyes and raise your hand.` : `${label}, open your eyes and look at me.`,
      then: silent ? `${label}, close your eyes.` : undefined,
      note: plural(s) ? `Tap the ${s.count} players who opened their eyes.` : 'Tap the player who responded.',
    };
  }
  const t = (say: string, note: string, then: string | undefined = close): Script => ({ title: name, say, then, note });
  if (s.kind === 'fake') {
    const why = s.why === 'dead' ? `The ${name} is dead, but the village doesn’t know. Read the lines, wait a moment, then move on.` : `The ${name} has nothing left to use. Call the role anyway, wait a moment, then move on.`;
    return t(`${name}, open your eyes and make your choice.`, why);
  }
  switch (s.role) {
    case 'cupid': return t('Cupid, point to two players who will fall in love.', 'Tap both Lovers. Cupid may be one of them.');
    case 'lovers': return t('I will tap two players on the shoulder. Lovers, open your eyes and look at each other.', `Tap ${list(g.lovers.map(i => byId(g, i).name)) || 'nobody'} on the shoulder.`);
    case 'mason': return { ...t('Masons, open your eyes and see who you can trust.', `Masons: ${who(g, p => p.role === 'mason')}.`), title: 'Masons' };
    case 'bodyguard': return t('Bodyguard, open your eyes. Who will you protect tonight?', 'Tap the protected player. The Bodyguard may protect themselves.');
    case 'pack':
      if (s.kind === 'note') return { title: 'The pack is sick', say: 'The werewolves sleep badly tonight.', note: 'They ate the Diseased last night, so they don’t wake up tonight.' };
      if (s.kind === 'show') return t('Werewolves, look around and remember your pack.', `The pack: ${who(g, isWolf)}. Nobody is eaten on the first night.`);
      return t('Werewolves, open your eyes. Choose your victim.', s.why === 'sick' ? 'The pack is sick from eating the Diseased. Let them choose, but nobody will be eaten.'
        : g.doubleNight === g.night ? 'The Wolf Cub died, so the pack chooses two victims tonight.' : 'Tap the player the whole pack points to.');
    case 'minion': return t('Minion, open your eyes. Werewolves, keep your eyes closed and raise a thumb.', `Let the Minion see: ${who(g, isWolf)}.`, 'Werewolves, lower your thumbs. Minion, close your eyes.');
    case 'cursed': { const c = holder(g, 'cursed'); return t('Cursed, open your eyes and look at me.', c?.turned ? `Thumbs up: ${c.name} is now a werewolf and wakes with the pack.` : `Shake your head: ${c?.name ?? 'the Cursed'} is still a villager.`); }
    case 'witch': return t('Witch, open your eyes. This is tonight’s victim. Will you heal? Will you poison?', 'Point to the victim, or shrug if there is none.');
    case 'seer': { const a = seerActor(g); return t('Seer, open your eyes. Who do you want to check?', a?.role === 'apprentice' ? `${a.name} is the Apprentice and is now the Seer. Tap ${a.name} on the shoulder.` : 'Tap the player the Seer points to, and the answer will appear here.'); }
    case 'pi': return t('P.I., open your eyes. Do you want to investigate tonight?', 'Once per game. The answer covers the chosen player and both neighbors.');
    case 'sorceress': return t('Sorceress, open your eyes. Who might be the Seer?', 'Tap the player the Sorceress points to.');
    case 'spellcaster': return t('Spellcaster, open your eyes. Who will be silent tomorrow?', 'Optional. Each player can only be silenced once per game.');
    case 'hag': return t('Old Hag, open your eyes. Who must leave the village tomorrow?', 'That player can’t talk, vote or be killed tomorrow.');
    case 'cultleader': return t('Cult Leader, open your eyes. Who joins your cult?', 'Don’t tell the new member.');
    default: return t(`${name}, open your eyes.`, '');
  }
}

const NIGHTFALL = ['The moon climbs over the rooftops. Everyone, close your eyes.', 'Lanterns go out, one by one. Everyone, close your eyes.', 'Fog rolls in from the forest. Everyone, close your eyes.', 'Somewhere past the mill, something howls. Everyone, close your eyes.'];
const SUNRISE = ['The rooster crows. Everyone, open your eyes.', 'Pale light creeps over the hills. Everyone, open your eyes.', 'The baker unlocks the shop. Everyone, open your eyes.', 'The church bell rings. Everyone, open your eyes.'];
const HOW: Record<Cause, string> = { wolves: 'did not survive the night', poison: 'did not survive the night', wound: 'did not survive the night', grief: 'did not survive the night', hunter: 'was shot by the Hunter', vote: 'has been executed', narrator: 'has left the game' };

export const nightfall = (g: Game) => (g.config.options.tone === 'plain' ? 'Night falls. Everyone, close your eyes.' : NIGHTFALL[(g.night - 1) % 4]);
export const sunrise = (g: Game) => (g.config.options.tone === 'plain' ? 'Morning comes. Everyone, open your eyes.' : SUNRISE[(g.night - 1) % 4]);

/** What the village is told about a dead player's card. */
export function revealed(g: Game, id: string): string {
  const p = byId(g, id), mode = g.config.options.reveal;
  if (!p.role || mode === 'none') return '';
  if (mode === 'side') return isWolf(p) ? ` ${p.name} was a werewolf.` : ` ${p.name} was not a werewolf.`;
  return ` ${p.name} was the ${ROLES[p.role].name}${p.turned ? ', turned werewolf' : ''}.`.replace(/the (Villager|Werewolf|Mason)/, 'a $1');
}

/** One line to read aloud per death. Night deaths never give away how someone died. */
export function announce(g: Game): string[] {
  const out = g.news.map(({ id, cause }) => `${byId(g, id).name} ${cause === 'grief' && g.phase === 'dusk' ? 'died of a broken heart' : HOW[cause]}.${revealed(g, id)}`);
  if (g.phase === 'dusk' && g.princeSaved) out.unshift(`${byId(g, g.princeSaved).name} is the Prince, and lives!`);
  if (g.phase === 'dawn') {
    if (!g.news.length) out.push('Everyone survived the night.');
    if (g.silenced) out.push(`${byId(g, g.silenced).name} may not speak today.`);
    if (g.exiled) out.push(`${byId(g, g.exiled).name} must leave the village until tonight.`);
  }
  return out;
}

export const ENDING = {
  village: { title: 'The village wins', text: 'Every werewolf is gone, and the village can finally sleep.' },
  wolves: { title: 'The werewolves win', text: 'The pack no longer needs to hide.' },
  lovers: { title: 'The Lovers win', text: 'Against both sides, only the two of them are left.' },
  lone: { title: 'The Lone Wolf wins', text: 'No village and no pack. Just the way the Lone Wolf likes it.' },
  cult: { title: 'The cult wins', text: 'Everyone still standing answers to the Cult Leader.' },
  none: { title: 'Nobody wins', text: 'The village stands empty.' },
};

// ---------- With player phones ----------

type Style = 'closed' | 'everyone';
/** What to read aloud when players choose on their phones, so nobody points or raises a thumb. */
export function phoneScript(g: Game, s: Step, style: Style): Script {
  const base = script(g, s), every = style === 'everyone', plain = s.role === 'pack' ? 'Werewolves' : s.role === 'lovers' ? 'Lovers' : s.role === 'mason' ? 'Masons' : ROLES[s.role].name;
  if (s.kind === 'note') return base;
  const seer = s.role === 'seer' ? seerActor(g) : undefined;
  const note = s.kind === 'fake' ? base.note
    : s.role === 'lovers' ? `Lovers: ${list(g.lovers.map(i => byId(g, i).name)) || 'nobody'}.`
    : s.role === 'mason' ? `Masons: ${who(g, p => p.role === 'mason')}.`
    : s.role === 'pack' ? `The pack: ${who(g, isWolf)}.${s.kind === 'show' ? ' Nobody is eaten on the first night.' : s.why === 'sick' ? ' They are sick from eating the Diseased. Let them choose, but nobody will be eaten.' : g.doubleNight === g.night ? ' The Wolf Cub died, so they choose two victims tonight.' : ''}`
    : s.role === 'minion' ? `The Minion sees: ${who(g, isWolf)}.`
    : s.role === 'cursed' ? `${holder(g, 'cursed')?.name ?? 'The Cursed'} is ${holder(g, 'cursed')?.turned ? 'now a werewolf' : 'still a villager'}.`
    : seer?.role === 'apprentice' ? `${seer.name} is the Apprentice and is now the Seer.${every ? '' : ` Touch ${seer.name} on the shoulder.`}` : '';
  // Nobody knows they are in love until they look, so everyone looks.
  const say = s.role === 'lovers' ? (every ? 'Everyone, check your phone. Two of you are in love.' : 'Everyone, open your eyes and look only at your own phone. Two of you are in love.')
    : every ? `${plain}, it’s your turn. Everyone, choose on your phones.` : `${plain}, open your eyes and look at your phone${plain.endsWith('s') ? 's' : ''}.`;
  const then = every ? 'Everyone, hold to read your phone.' : s.role === 'lovers' ? 'Everyone, close your eyes.' : `${plain}, close your eyes.`;
  return { title: plain, say, then, note };
}
export const phoneNightfall = (g: Game, style: Style) => (style === 'closed' ? nightfall(g) : nightfall(g).replace('Everyone, close your eyes.', 'Everyone, eyes on your own phone.'));
export const phoneSunrise = (g: Game, style: Style) => (style === 'closed' ? sunrise(g) : sunrise(g).replace('Everyone, open your eyes.', 'Everyone, look up.'));
