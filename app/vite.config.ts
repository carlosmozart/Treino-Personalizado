/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

// base relativa: o mesmo build serve o GitHub Pages (subcaminho /Treino-Personalizado/) e o
// WebView do Capacitor, sem reconfigurar caminhos.
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    tailwindcss(),
    // a versão na página: a conferência do APK sabe de que build veio o conteúdo (scripts/check-apk.mjs)
    { name: 'app-version', transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'app-version', content: pkg.version }, injectTo: 'head' }] },
    VitePWA({
      // a troca de versão é anunciada pelo app (prompt), nunca recarrega no meio de um treino
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'Treino Personalizado',
        short_name: 'Meu Treino',
        description: 'Treino, peso e progresso — tudo salvo no seu aparelho.',
        lang: 'pt-BR',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#000000',
        theme_color: '#000000',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
        ]
      },
      workbox: {
        // tudo que o build gera fica disponível offline; nenhuma rota externa é cacheada
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
        navigateFallback: 'index.html',
        // arte do personagem do modo RPG (~3,5 MB, .webp): fora do pré-cache, para quem não usa o modo
        // não baixar; guardada na primeira vez que aparece e servida do cache daí em diante
        runtimeCaching: [{
          urlPattern: /\/rpg\/retrato\//,
          handler: 'CacheFirst',
          options: { cacheName: 'rpg-retrato', expiration: { maxEntries: 400 } }
        }],
        // a página de divulgação (/convite/, posta pelo workflow do Pages) abre como ela mesma
        navigateFallbackDenylist: [/\/convite\//]
      }
    })
  ],
  build: { target: 'es2022', sourcemap: true },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test-setup.ts'],
    // o teste de contraste lê as cores do index.css (sem isto, o Vitest entrega o CSS vazio)
    css: { include: [/index\.css/] }
  }
});
