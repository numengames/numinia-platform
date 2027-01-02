// The fixed limits of the plug: rates, sizes, reaches. The server, the catalog and limits.json read them.
import type { Rate } from "./declaracion.ts";

export const DEFAULT_RATE: Rate = { perSecond: 4, burst: 8 };
export const STORE_VALUE_MAX = 4096;      // bytes of JSON per stored key (S4)
export const STORE_KEYS_MAX = 10_000;     // keys per feature store (S4)
export const STATE_RADIUS_M = 64;         // J9: a thing in the world (state set with `at`) reaches players this close, by default
export const STATE_REFRESH_TICKS = 10;    // J9: who has which things is recomputed every 0.5 s as people move
export const FORGET_FACTOR = 1.25;        // J9: a thing a player has is forgotten only past radius × 1.25 (no flapping at the edge)
export const NEAR_RADIUS_M = 32;          // default reach of an event sent { near }
export const QUEUE_PER_PLAYER = 32;       // intents waiting for the next tick, per player
export const STATE_KEY_BYTES = 64;
export const RESERVED_PATHS = ["/health", "/metrics", "/ws"];
export const RAYO_RATE: Rate = { perSecond: 4, burst: 8 }; // M6 h12: same cap as an intent (design M6 §4.1)
export const RAYO_MAX_M = 50;             // M6 h12: how far a ray reaches when a feature does not say (limits.json: feature_ray_reach_default)
