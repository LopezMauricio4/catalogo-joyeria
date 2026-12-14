import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { notFoundCopy } from './src/data/notFound.js'

const homePreload = /\s*<link\b[^>]*\bdata-home-preload\b[^>]*>/

const site = 'https://www.alpezjoyeria.com'
// Short links to one material's catalogue (/laminado, /oro-18k), each with its own share preview.
export const materialLinks = [
  { file: 'laminado.html', path: '/laminado', title: 'Oro laminado 18k · Alpez Joyería', description: 'Catálogo de joyas en oro laminado 18k. Garantía de 1 año por cambio de tonalidad. Asesoría por WhatsApp.', image: '/social/compartir-laminado.jpg', alt: 'Manilla de balines en oro laminado 18k' },
  { file: 'oro-18k.html', path: '/oro-18k', title: 'Oro 18k · Alpez Joyería', description: 'Catálogo de joyas en oro 18k. Garantía de por vida en el material. Asesoría por WhatsApp.', image: '/social/compartir-oro-18k.jpg', alt: 'Manilla con balines y medalla en oro 18k' },
]
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
export function withPreview(html, link) {
  const meta = (attribute, key, content) => `<meta ${attribute}="${key}" content="${escapeHtml(content)}" />`
  const url = `${site}${link.path}`
  const image = `${site}${link.image}`
  const tags = [
    meta('name', 'description', link.description), meta('property', 'og:type', 'website'), meta('property', 'og:site_name', 'Alpez Joyería'),
    meta('property', 'og:locale', 'es_CO'), meta('property', 'og:title', link.title), meta('property', 'og:description', link.description),
    meta('property', 'og:url', url), meta('property', 'og:image', image), meta('property', 'og:image:width', '1200'), meta('property', 'og:image:height', '630'),
    meta('property', 'og:image:alt', link.alt), meta('name', 'twitter:card', 'summary_large_image'), meta('name', 'twitter:title', link.title),
    meta('name', 'twitter:description', link.description), meta('name', 'twitter:image', image), `<link rel="canonical" href="${url}" />`,
  ]
  return html
    .replace(/<title>.*?<\/title>/is, `<title>${escapeHtml(link.title)}</title>`)
    .replace(/<meta\b(?=[^>]*(?:name|property)\s*=\s*["'](?:description|og:[^"']*|twitter:[^"']*)["'])[^>]*>/gis, '')
    .replace('</head>', `${tags.join('\n    ')}\n  </head>`)
}

const storefrontHtml = {
  name: 'alpez-storefront-html',
  transformIndexHtml(html, { server, originalUrl }) {
    const pathname = originalUrl?.split('?')[0];
    return server && pathname && pathname !== '/' ? html.replace(homePreload, '') : html;
  },
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      const index = bundle['index.html'];
      if (index?.type !== 'asset' || typeof index.source !== 'string') this.error('No se pudo generar el HTML base de Alpez.');
      const appHtml = index.source.replace(homePreload, '');
      this.emitFile({ type: 'asset', fileName: 'app.html', source: appHtml });
      materialLinks.forEach(link => this.emitFile({ type: 'asset', fileName: link.file, source: withPreview(appHtml, link) }));
      const errorHtml = appHtml
        .replace(/<title>.*?<\/title>/is, `<title>${escapeHtml(notFoundCopy.title)} · Alpez Joyería</title>`)
        .replace('<div id="root"></div>', `<div id="root"><main class="shop-shell catalog-empty">
          <h1>${escapeHtml(notFoundCopy.title)}</h1>
          <p>${escapeHtml(notFoundCopy.description)}</p>
          <a href="/catalogo" class="shop-button">${escapeHtml(notFoundCopy.action)}</a>
        </main></div>`);
      this.emitFile({ type: 'asset', fileName: '404.html', source: errorHtml });
    },
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), storefrontHtml],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
        secure: false,
      },
    },
  },
})
