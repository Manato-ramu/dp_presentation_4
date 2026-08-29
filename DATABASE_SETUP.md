# Database Setup

The shared demo ranking uses Supabase PostgreSQL. The browser must never receive the service role key.

1. Create a Supabase project.
2. Open the SQL Editor and run `supabase/schema.sql`.
3. Copy `.env.example` to `.env.local`.
4. Fill in `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the Supabase project settings.
5. Keep `.env.local` out of Git. The existing `.gitignore` already ignores local environment files.

The `ranking_entries` table stores only a nickname, the calculated Dp value, the MBTI code, and the creation time. Row Level Security is enabled; server-side API access will use the service role key.