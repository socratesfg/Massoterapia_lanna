
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://setwzksvoffifmsgqeab.supabase.co";

const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_THPvHsHLnrSYK3rwvWb6qQ_VDQp0Ysn";

if (!SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY.trim() === "") {
  throw new Error("Configure a chave pública do Supabase no arquivo supabase.js.");
}

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);
