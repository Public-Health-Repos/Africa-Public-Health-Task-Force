import { defineMiddleware } from 'astro:middleware';
import { u } from './lib/paths';
import { explain } from './lib/terms';

/** Not on the glossary itself, the printed two-page briefs, or the editors' pages. */
const OFF = /^\/(glossary|admin|members)\b|\/brief\/?$/;

/** Runs once for each page while the site is built: hard words explain themselves (src/lib/terms.ts). */
export const onRequest = defineMiddleware(async (context, next) => {
  const page = await next();
  if (OFF.test(context.routePattern) || !page.headers.get('content-type')?.startsWith('text/html')) return page;
  return new Response(explain(await page.text(), u('/glossary/')), { status: page.status, headers: page.headers });
});
