-- BibRun — login (Supabase Auth): cada conta fica ligada a, no máximo, um perfil de atleta.
-- Um resultado no perfil de uma conta não muda de dono quando outra pessoa o tenta guardar (ver saveClaims).
ALTER TABLE athlete ADD COLUMN IF NOT EXISTS user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

-- Verificação
SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'athlete' AND column_name = 'user_id';
