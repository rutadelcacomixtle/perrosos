import { createClient } from "@supabase/supabase-js";
// Tiene que evaluarse antes que createClient, que consume el hash.
import "./authLink";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseKey);
