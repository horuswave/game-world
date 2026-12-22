import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** null when the two env vars are missing; the game then runs solo only. */
export const supabase = url && key ? createClient(url, key, { realtime: { params: { eventsPerSecond: 5 } } }) : null;

export const multiplayerEnabled = supabase !== null;
