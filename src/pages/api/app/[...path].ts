import type { APIRoute } from 'astro';
import { handleAppApi } from '../../../lib/app-api';

// The board's phone app (mobile/): see lib/app-api.ts. Its own sign-in, not Cloudflare Access.
export const ALL: APIRoute = ({ request, params }) => handleAppApi(request, params.path ?? '');
