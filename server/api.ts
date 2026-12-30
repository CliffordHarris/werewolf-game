import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Store } from '@netlify/blobs';
import { readGame, type GameRecord } from '../src/engine/history.ts';

export const MIN_PASSCODE = 8, MAX_BATCH = 20, MAX_BODY = 2_000_000;
const ID = /^[\w-]{1,40}$/, TOKEN = /^[a-f0-9]{32}$/;

const send = (status: number, body: unknown) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const no = (status: number, error: string) => send(status, { error });
const digest = (s: string) => createHash('sha256').update(s).digest();
const mapAll = <T, U>(list: T[], f: (x: T) => Promise<U>) => Promise.all(list.map(f));

export interface Codes { group?: string; narrator?: string }
const is = (given: string, code: string) => timingSafeEqual(digest(given), digest(code));
/** A missing, short or shared narrator passcode lets nobody in, rather than everyone. */
export const isNarrator = (given: string, { group, narrator }: Codes) => !!narrator && narrator.length >= MIN_PASSCODE && narrator !== group && is(given, narrator);

/**
 * The group's shared history. The group passcode reads and adds games. The narrator passcode also deletes and restores them.
 *   games/<id>  a finished game. Never overwritten.
 *   gone/<id>   marks a deleted game, so other devices remove their copy instead of adding it back.
 *   links/<t>   the game a share link opens; link/<id> is the reverse, so each game has one link.
 */
export async function handle(req: Request, store: Store, { group, narrator }: Codes): Promise<Response> {
  const url = new URL(req.url), [, , area, id, extra, more] = url.pathname.split('/');
  if (more !== undefined) return no(404, 'Not found.');

  // A share link opens its one game without the passcode.
  if (area === 'shared' && req.method === 'GET' && extra === undefined) {
    const game = TOKEN.test(id ?? '') ? await store.get(`links/${id}`) : null;
    const found = game && !(await store.get(`gone/${game}`)) ? await store.get(`games/${game}`, { type: 'json' }) : null;
    return found ? send(200, { game: found }) : no(404, 'That link doesn’t open a game. It may have been deleted.');
  }
  if (area !== 'games') return no(404, 'Not found.');

  if (!group || group.length < MIN_PASSCODE) return no(503, `Online history isn’t set up yet. The site needs a passcode of at least ${MIN_PASSCODE} characters.`);
  let given = '';
  try { given = decodeURIComponent((req.headers.get('authorization') ?? '').replace(/^Bearer /, '')); } catch { /* counts as wrong */ }
  const mayDelete = isNarrator(given, { group, narrator });
  if (!mayDelete && !is(given, group)) return no(401, 'That passcode isn’t right.');

  if (id === undefined && req.method === 'GET') {
    const ids = url.searchParams.get('ids')?.split(',');
    if (ids) {
      if (ids.length > MAX_BATCH || !ids.every(i => ID.test(i))) return no(400, 'Bad request.');
      const games = await mapAll(ids, async i => ((await store.get(`gone/${i}`)) ? null : await store.get(`games/${i}`, { type: 'json' }) as GameRecord | null));
      return send(200, { games: games.filter(Boolean) });
    }
    // Anything that isn't a game id is left out, so one stray entry can't stop every device from syncing.
    const keys = async (prefix: string) => (await store.list({ prefix })).blobs.map(b => b.key.slice(prefix.length)).filter(i => ID.test(i));
    const [all, gone] = await Promise.all([keys('games/'), keys('gone/')]), dead = new Set(gone);
    return send(200, { games: all.filter(i => !dead.has(i)), gone, narrator: mayDelete });
  }

  if (id === undefined && req.method === 'POST') {
    if (+(req.headers.get('content-length') ?? 0) > MAX_BODY) return no(413, 'Too much at once.');
    const text = await req.text();
    if (text.length > MAX_BODY) return no(413, 'Too much at once.');
    let games: unknown, restore: unknown;
    try { ({ games, restore } = JSON.parse(text)); } catch { return no(400, 'Bad request.'); }
    if (!Array.isArray(games) || games.length > MAX_BATCH) return no(400, 'Bad request.');
    const back = new Set(mayDelete && Array.isArray(restore) ? restore : []);
    const saved: string[] = [], refused: string[] = [];
    await mapAll(games, async raw => {
      let g: GameRecord;
      try { g = readGame(raw); if (!ID.test(g.id)) throw new Error(); } catch { refused.push(String((raw as GameRecord | null)?.id).slice(0, 40)); return; }
      if (back.has(g.id)) await store.delete(`gone/${g.id}`);
      else if (await store.get(`gone/${g.id}`)) { refused.push(g.id); return; }
      await store.setJSON(`games/${g.id}`, g, { onlyIfNew: true });
      saved.push(g.id);
    });
    return send(200, { saved, refused });
  }

  if (id !== undefined && !ID.test(id)) return no(400, 'Bad request.');
  if (id !== undefined && extra === undefined && req.method === 'DELETE') {
    if (!mayDelete) return no(403, 'Only the narrator passcode can delete games.');
    // Mark it first: if the second step fails, the game still counts as deleted.
    await store.set(`gone/${id}`, new Date().toISOString());
    await store.delete(`games/${id}`);
    return send(200, { ok: true });
  }
  if (id !== undefined && extra === 'link' && req.method === 'POST') {
    if ((await store.get(`gone/${id}`)) || !(await store.getMetadata(`games/${id}`))) return no(404, 'That game isn’t in the group’s history yet.');
    await store.set(`link/${id}`, randomBytes(16).toString('hex'), { onlyIfNew: true });
    const token = (await store.get(`link/${id}`))!;
    await store.set(`links/${token}`, id);
    return send(200, { token });
  }
  return no(405, 'Not allowed.');
}
