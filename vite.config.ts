import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { localHistory } from './server/dev.ts';

export default defineConfig({
  plugins: [react(), localHistory(), VitePWA({
    registerType: 'prompt',
    workbox: { navigateFallbackDenylist: [/^\/api\//], globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
    manifest: { name: 'Moonkeeper', short_name: 'Moonkeeper', description: 'A narrator’s helper for werewolf party games', theme_color: '#37206f', background_color: '#37206f', display: 'standalone', icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] },
  })],
});
