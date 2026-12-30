import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/grandstander/500.css';
import '@fontsource/grandstander/700.css';
import '@fontsource/grandstander/800.css';
import '@fontsource/grenze-gotisch/700.css';
import './style.css';
import { DEFS } from './art/characters';

// Players' phones and the narrator's app share an address, but each loads only its own code.
const App = lazy(() => import('./App').then(m => ({ default: m.App }))), Phone = lazy(() => import('./phone/Phone').then(m => ({ default: m.Phone })));
const link = () => location.hash.match(/^#play=([a-f0-9]{32})$/)?.[1], room = link();
addEventListener('hashchange', () => { if (link() !== room) location.reload(); });
createRoot(document.getElementById('root')!).render(<StrictMode>
  <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: DEFS }} />
  <Suspense>{room ? <Phone room={room} /> : <App />}</Suspense>
</StrictMode>);
