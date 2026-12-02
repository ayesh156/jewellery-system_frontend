import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';

/**
 * Normalizes a subpath string to always have a leading and trailing slash (e.g. `/demo/jewellery-pos/`).
 */
function normalizeBase(subpath?: string): string {
  const raw = (subpath || '/demo/jewellery-pos').trim();
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

/**
 * Vite plugin that redirects `/` or `/demo/jewellery-pos` (without trailing slash)
 * to `/demo/jewellery-pos/` before Vite's built-in base middleware runs, preventing
 * local dev/preview base-URL warning screens, and updates `<title>` for demo builds.
 */
function demoSubpathPlugin(isDemo: boolean, normalizedBase: string): Plugin {
  const baseNoTrailing = normalizedBase.replace(/\/$/, '');

  const attachRedirect = (middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void }) => {
    if (!isDemo || normalizedBase === '/') return;
    middlewares.use((req, res, next) => {
      const rawUrl = req.url || '/';
      const [pathname, search] = rawUrl.split('?');
      if (pathname === '/' || pathname === baseNoTrailing) {
        const target = search ? `${normalizedBase}?${search}` : normalizedBase;
        res.statusCode = 302;
        res.setHeader('Location', target);
        res.end();
        return;
      }
      next();
    });
  };

  return {
    name: 'demo-subpath-redirect-and-title',
    configureServer(server) {
      attachRedirect(server.middlewares);
    },
    configurePreviewServer(server) {
      attachRedirect(server.middlewares);
    },
    transformIndexHtml(html) {
      if (!isDemo) return html;
      return html.replace(
        /<title>[\s\S]*?<\/title>/i,
        '<title>Aurelia Gold & Jewellery POS — Live Demo | Nebula Infinite</title>',
      );
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const isDemo = env.VITE_DEMO_MODE === 'true';
  const base = isDemo ? normalizeBase(env.VITE_DEMO_SUBPATH) : '/';

  return {
    base,
    plugins: [
      demoSubpathPlugin(isDemo, base),
      react({
        babel: {
          plugins: [['babel-plugin-react-compiler']],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: (id) => {
            // Split node_modules into separate chunks
            if (id.includes('node_modules')) {
              // React ecosystem
              if (id.includes('react') || id.includes('react-dom') || id.includes('react-router')) {
                return 'vendor-react';
              }
              // Icons library (often large)
              if (id.includes('lucide-react')) {
                return 'vendor-icons';
              }
              // PDF library (large)
              if (id.includes('jspdf') || id.includes('fflate') || id.includes('@aspect')) {
                return 'vendor-pdf';
              }
              // Other vendor libraries
              return 'vendor';
            }

            // Split pages into separate chunks by module
            if (id.includes('/src/pages/')) {
              // Pawning module
              if (id.includes('Pawn') || id.includes('PayInterest') || id.includes('Redeem')) {
                return 'pages-pawning';
              }
              // Repair module
              if (id.includes('Repair')) {
                return 'pages-repairs';
              }
              // Invoice/Sales module
              if (id.includes('Invoice') || id.includes('Sales')) {
                return 'pages-invoices';
              }
              // GRN module
              if (id.includes('GRN')) {
                return 'pages-grn';
              }
              // Other pages
              return 'pages-misc';
            }

            // Split printable components
            if (id.includes('/src/components/Printable')) {
              return 'printables';
            }

            // Split mock data (often large)
            if (id.includes('/src/data/') || id.includes('/src/demo/')) {
              return 'mock-data';
            }
          },
        },
      },
      chunkSizeWarningLimit: 600,
    },
  };
});
