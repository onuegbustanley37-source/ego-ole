import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function readPackageVersion(): string {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string };
    return parsed.version || '1.2.4';
  } catch {
    return '1.2.4';
  }
}

function getEmbeddedImageManifestEntries(revision: string): Array<{ url: string; revision: string }> {
  try {
    const imagesDir = path.resolve(process.cwd(), 'src/assets/images');
    if (!fs.existsSync(imagesDir)) return [];
    return fs
      .readdirSync(imagesDir)
      .filter((name) => /\.(png|jpe?g|webp|svg|ico)$/i.test(name))
      .map((name) => ({
        url: `/src/assets/images/${name}`,
        revision,
      }));
  } catch {
    return [];
  }
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const resolvedOneSignalAppId = (
    env.VITE_ONESIGNAL_APP_ID ||
    process.env.VITE_ONESIGNAL_APP_ID ||
    env.ONESIGNAL_APP_ID ||
    process.env.ONESIGNAL_APP_ID ||
    '999470f4-2962-496c-b7d6-7bf3ccd5b6fc'
  ).trim();
  const appVersion = readPackageVersion();
  const buildId =
    command === 'build' ? `${appVersion}-${Date.now()}` : `${appVersion}-dev`;
  const versionPayload = {
    version: appVersion,
    buildId,
    builtAt: new Date().toISOString(),
  };

  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __APP_BUILD_ID__: JSON.stringify(buildId),
      'import.meta.env.VITE_ONESIGNAL_APP_ID': JSON.stringify(resolvedOneSignalAppId),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        manifest: false,
        includeAssets: [],
        workbox: {
          cacheId: 'ego-ole-v1.3.4',
          importScripts: ['/sw-push.js'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: null,
          globPatterns: ['**/*.{js,css,ico,png,svg,jpg,jpeg,webp,woff,woff2}'],
          globIgnores: [
            '**/version.json',
            '**/manifest.json',
            '**/manifest.webmanifest',
            '**/*.html',
            '**/sw.js',
            '**/sw-push.js',
            '**/OneSignalSDKWorker.js',
            '**/dev-sw.js',
            '**/registerSW.js',
            '**/workbox-*.js',
          ],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: ({ request }) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'ego-ole-html-v1.3.4',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^\/(manifest\.json|manifest\.webmanifest)(\?.*)?$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'ego-ole-manifest-v1.3.4',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 2,
                  maxAgeSeconds: 60 * 60,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^\/(version\.json|sw\.js|dev-sw\.js|sw-push\.js|OneSignalSDKWorker\.js|registerSW\.js)(\?.*)?$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^\/api(\/|$)/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^\/(src\/assets|assets)\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'ego-ole-local-assets',
                expiration: {
                  maxEntries: 150,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/.*\.supabase\.co\/auth\/v1\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/.*\.supabase\.co\/rest\/v1\/(vendors|admin|vendor|orders|notifications|subscriptions).*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/.*\.supabase\.co\/rest\/v1\/.*/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'ego-ole-public-data',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/.*\.supabase\.co\/storage\/v1\/object\/public\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'ego-ole-market-images',
                expiration: {
                  maxEntries: 120,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'classic',
        },
      }),
      {
        name: 'copy-unbundled-src-assets-and-version',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const rootDir = process.cwd();
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(
              path.resolve(distDir, 'version.json'),
              JSON.stringify(versionPayload, null, 2),
              'utf-8'
            );
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), '.'),
      },
    },
    server: {
      hmr: false,
      watch: null,
    },
  };
});
