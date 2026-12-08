import postgres from "postgres";

// Uma ligação partilhada por instância (evita esgotar ligações em serverless / hot reload).
const globalForDb = globalThis as unknown as { sql?: ReturnType<typeof postgres> };

export const sql =
  globalForDb.sql ??
  postgres(process.env.DATABASE_URL ?? "", {
    max: 5,
    idle_timeout: 20,
    // Neon/Supabase: o URL já traz ?sslmode=require. Em local usar ?sslmode=disable.
    prepare: false, // compatível com poolers (pgbouncer / Supabase transaction mode)
  });

if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;
