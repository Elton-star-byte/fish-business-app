import { createClient } from '@supabase/supabase-js';

const supabaseUrl = "https://yaclyegmuxsnskgpnihe.supabase.co";
const supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlhY2x5ZWdtdXhzbnNrZ3BuaWhlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTcxODI3OTAsImV4cCI6MjA3Mjc1ODc5MH0.p7-vUDubIIb3l6pad-2lGTtXrBP1nrSNaDVN3RmPckA";
const supabase = createClient(supabaseUrl, supabaseKey);

export default supabase;