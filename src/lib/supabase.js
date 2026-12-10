import { createClient } from '@supabase/supabase-js';

// Значення беруться з файлу .env (префікс VITE_ обов'язковий, інакше Vite їх не побачить)
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !key) {
  throw new Error('Не знайдено VITE_SUPABASE_URL або VITE_SUPABASE_ANON_KEY у файлі .env');
}

export const supabase = createClient(url, key);
