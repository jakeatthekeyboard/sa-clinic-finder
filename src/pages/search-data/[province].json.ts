/**
 * One small static file per province, holding the Department of Health list for the
 * search pages. Downloaded only when a reader types a search, so the search page itself
 * stays light on mobile data.
 */
import type { APIRoute } from 'astro';
import { PROVINCES, provinceSlug } from '../../data/helpers';
import { registerByProvince, notCare } from '../../data/register-facilities';
import { encodeDept } from '../../lib/search';

export function getStaticPaths() {
  return PROVINCES.map((p) => ({ params: { province: provinceSlug(p) }, props: { name: p } }));
}

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(encodeDept(registerByProvince(props.name), notCare)), {
    headers: { 'Content-Type': 'application/json' },
  });
