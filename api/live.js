// Vercel entry point. The work is in server/live.js.
import { handle } from '../server/live.js';

const run = (request) => handle(request, request.headers.get('x-forwarded-for')?.split(',')[0].trim());

export const GET = run;
export const POST = run;
export const maxDuration = 60;
