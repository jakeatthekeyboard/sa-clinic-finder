/** Every article page passes through the source gate before it is published. */
import { defineMiddleware } from 'astro:middleware';

/** Facility pages take their article text through gateData; register pages have none. */
export const ARTICLE = /^\/(?:(xh|zu)(?:\/|$))?(?:|guide|contact|about|guides(?:\/[^/]+)?|services(?:\/[^/]+)?|clinics(?:\/[^/]+)?)\/?$/;

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  const match = context.url.pathname.replace(/\.html$/, '').replace(/\/index$/, '/').match(ARTICLE);
  if (!context.isPrerendered || !match || !response.headers.get('content-type')?.includes('text/html')) return response;
  const { gatePage } = await import('./lib/source-gate-page.mjs');
  const lang = (match[1] ?? 'en') as 'en' | 'xh' | 'zu';
  const { html, hidden } = gatePage(await response.text(), lang, context.url.pathname.replace(/\.html$/, ''));
  if (hidden.length) {
    const { appendFileSync } = await import('node:fs');
    appendFileSync('.source-gate.jsonl', JSON.stringify({ page: context.url.pathname, lang, hidden }) + '\n');
  }
  return new Response(html, { status: response.status, headers: response.headers });
});
