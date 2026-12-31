import type { APIRoute } from 'astro';
import { erasureDoor } from '../../../lib/personal-data';
import { runtimeBinding } from '../../../lib/runtime-env';

export const prerender = false;
/** Whether an account can be deleted on this deployment. */
export const GET: APIRoute = () => erasureDoor(runtimeBinding('TILL_ACCOUNTS'));
