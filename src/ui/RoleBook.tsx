import { LOOKS } from '../art/characters';
import { ROLES, ROLE_IDS, type Role } from '../engine/roles';
import { Character } from './Stage';
import { Dialog } from './Dialog';

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
export const WAKES: Record<Role['wakes'], string> = { never: 'Never wakes', first: 'Wakes on the first night', every: 'Wakes every night' };

export const RoleBook = ({ onClose }: { onClose: () => void }) => (
  <Dialog title="All characters" onClose={onClose} wide>
    <ul className="book">
      {ROLE_IDS.map(id => { const r = ROLES[id]; return (
        <li key={id} style={{ background: LOOKS[id].bg }}>
          <Character role={id} />
          <div><h3>{r.name} {signed(r.value)}</h3><p>{r.ability}</p>{r.tip && <p>{r.tip}</p>}<small>{id === 'apprentice' ? 'Wakes once the Seer is gone' : WAKES[r.wakes]}</small></div>
        </li>); })}
    </ul>
  </Dialog>
);
