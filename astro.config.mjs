import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { dateOf, pageDates } from './src/lib/pagedates.mjs';

// SITE_URL and SITE_BASE are set by the deploy workflow (GitHub Pages serves a
// project site under /<repo>/). Locally, and on a custom domain, the site runs at the root.
const site = process.env.SITE_URL || 'https://public-health-repos.github.io';
const base = (process.env.SITE_BASE || '/').replace(/\/?$/, '/');

/**
 * Authors write root-relative links in Markdown and the CMS ("/models/", "/uploads/x.pdf").
 * When the site is served from a sub-path, prefix those links after the build so
 * content never has to know where the site is hosted.
 */
function rebaseContentLinks() {
  return {
    name: 'rebase-content-links',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        if (base === '/') return;
        const root = fileURLToPath(dir);
        const walk = async (d) => {
          for (const e of await readdir(d, { withFileTypes: true })) {
            const p = path.join(d, e.name);
            if (e.isDirectory()) await walk(p);
            else if (e.name.endsWith('.html')) {
              const html = await readFile(p, 'utf8');
              const out = html.replace(/\b(href|src|poster)="\/(?!\/)([^"]*)"/g, (m, attr, rest) =>
                `/${rest}`.startsWith(base) || `/${rest}/` === base ? m : `${attr}="${base}${rest}"`,
              );
              if (out !== html) await writeFile(p, out);
            }
          }
        };
        await walk(root);
      },
    },
  };
}

/** The sitemap tells search engines when each page last changed, where that is known. */
const dates = pageDates();

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  integrations: [sitemap({ filter: (page) => !page.includes('/admin/'), serialize: (item) => ({ ...item, lastmod: dateOf(item.url, base, dates) }) }), rebaseContentLinks()],
});
