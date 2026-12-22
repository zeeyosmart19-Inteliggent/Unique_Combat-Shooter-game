-- UNIQUE COMBAT - PostgreSQL schema, migration 001. Mirrors the tables the services use (the tests run the same logic on SQLite).
-- STATUS: written, never run against PostgreSQL. Run with: psql -v ON_ERROR_STOP=1 -f 001_initial.sql  (use a migration tool such as node-pg-migrate or Flyway once a CI database exists).
BEGIN;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE TABLE schema_migrations (version int PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());

-- auth service owns these three tables (role uc_auth)
CREATE TABLE accounts (
  id uuid PRIMARY KEY, email citext UNIQUE, email_verified boolean NOT NULL DEFAULT false, pw_hash text,
  username citext UNIQUE NOT NULL, birth_year smallint, consent text NOT NULL DEFAULT 'not_needed' CHECK (consent IN ('not_needed','pending','granted')),
  token_version int NOT NULL DEFAULT 0, failed smallint NOT NULL DEFAULT 0, locked_until timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE identities (
  provider text NOT NULL CHECK (provider IN ('google','apple','steam','epic')), external_id text NOT NULL,
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, PRIMARY KEY (provider, external_id), UNIQUE (account_id, provider));
CREATE TABLE refresh_tokens (
  hash text PRIMARY KEY, family uuid NOT NULL, account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, device text NOT NULL,
  used boolean NOT NULL DEFAULT false, revoked boolean NOT NULL DEFAULT false, expires_at timestamptz NOT NULL);
CREATE INDEX refresh_family ON refresh_tokens(family); CREATE INDEX refresh_account ON refresh_tokens(account_id);
CREATE TABLE one_time_tokens (hash text PRIMARY KEY, kind text NOT NULL, account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, expires_at timestamptz NOT NULL, used boolean NOT NULL DEFAULT false);

-- profile service (role uc_profile)
CREATE TABLE profiles (account_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, display_name text NOT NULL, level int NOT NULL DEFAULT 1, xp bigint NOT NULL DEFAULT 0, mmr int NOT NULL DEFAULT 1000, loadout jsonb NOT NULL DEFAULT '{}', settings jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE entitlements (account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, item_id text NOT NULL, source text NOT NULL, granted_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (account_id, item_id));

-- party and social service (role uc_social)
CREATE TABLE friendships (a uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, b uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, state text NOT NULL CHECK (state IN ('pending','accepted','blocked')), created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (a, b), CHECK (a <> b));
CREATE TABLE parties (id uuid PRIMARY KEY, leader uuid NOT NULL REFERENCES accounts(id), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE party_members (party_id uuid NOT NULL REFERENCES parties(id) ON DELETE CASCADE, account_id uuid NOT NULL UNIQUE REFERENCES accounts(id) ON DELETE CASCADE, joined_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (party_id, account_id));

-- shop service: cosmetics only, no gameplay power (role uc_shop). Money handling is done by a payment provider; this table stores receipts' ids, never card data.
CREATE TABLE shop_items (id text PRIMARY KEY, name text NOT NULL, price_soft int, price_premium int, active boolean NOT NULL DEFAULT true);
CREATE TABLE purchases (id uuid PRIMARY KEY, account_id uuid NOT NULL REFERENCES accounts(id), item_id text NOT NULL REFERENCES shop_items(id), provider_receipt text UNIQUE, created_at timestamptz NOT NULL DEFAULT now());

-- matches, results, stats (roles uc_results, uc_stats)
CREATE TABLE matches (id text PRIMARY KEY, region text NOT NULL, mode text NOT NULL, started_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz);
CREATE TABLE match_results (match_id text NOT NULL REFERENCES matches(id), account_id uuid NOT NULL, placement smallint NOT NULL, eliminations smallint NOT NULL, seconds_alive int NOT NULL, PRIMARY KEY (match_id, account_id));
CREATE TABLE result_submissions (idempotency_key text PRIMARY KEY, match_id text NOT NULL, received_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE player_stats (account_id uuid PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, matches int NOT NULL DEFAULT 0, wins int NOT NULL DEFAULT 0, eliminations int NOT NULL DEFAULT 0, seconds_alive bigint NOT NULL DEFAULT 0);

-- least-privilege roles: one login role per service, only the tables it owns (see Docs/phase09_15/ops.md)
DO $$ BEGIN
  CREATE ROLE uc_auth LOGIN; CREATE ROLE uc_profile LOGIN; CREATE ROLE uc_social LOGIN; CREATE ROLE uc_shop LOGIN; CREATE ROLE uc_results LOGIN; CREATE ROLE uc_stats LOGIN;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON accounts, identities, refresh_tokens, one_time_tokens TO uc_auth;
GRANT SELECT ON accounts TO uc_profile, uc_social, uc_shop, uc_stats;
GRANT SELECT, INSERT, UPDATE ON profiles, entitlements TO uc_profile;
GRANT SELECT, INSERT, UPDATE, DELETE ON friendships, parties, party_members TO uc_social;
GRANT SELECT ON shop_items TO uc_shop; GRANT SELECT, INSERT ON purchases TO uc_shop; GRANT INSERT ON entitlements TO uc_shop;
GRANT SELECT, INSERT, UPDATE ON matches TO uc_results; GRANT INSERT ON match_results, result_submissions TO uc_results; GRANT SELECT ON result_submissions TO uc_results;
GRANT SELECT ON match_results TO uc_stats; GRANT SELECT, INSERT, UPDATE ON player_stats TO uc_stats;
INSERT INTO schema_migrations(version) VALUES (1);
COMMIT;
