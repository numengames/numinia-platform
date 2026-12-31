import { z } from 'zod';

// Object schemas probe for dynamic code at construction, before any parse.
// Even a caught probe violates the browser's script policy. Leave SSR unchanged.
if (!import.meta.env.SSR) z.config({ jitless: true });

export { z };
