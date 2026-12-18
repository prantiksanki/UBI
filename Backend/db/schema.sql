CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS firms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL
);
CREATE TABLE IF NOT EXISTS memberships (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  firm_id uuid NOT NULL REFERENCES firms ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','admin','accountant','client')),
  PRIMARY KEY (user_id, firm_id)
);
CREATE TABLE IF NOT EXISTS clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id uuid NOT NULL REFERENCES firms ON DELETE CASCADE,
  name text NOT NULL,
  -- bumped whenever the searchable set changes; part of every cache key
  index_version integer NOT NULL DEFAULT 0,
  UNIQUE (firm_id, name)
);
CREATE TABLE IF NOT EXISTS assignments (
  client_id uuid NOT NULL REFERENCES clients ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  PRIMARY KEY (client_id, user_id)
);
CREATE TABLE IF NOT EXISTS invites (
  token text PRIMARY KEY,
  firm_id uuid NOT NULL REFERENCES firms ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL,
  client_id uuid REFERENCES clients ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
-- A document row is also its processing job; the document id is the job id.
CREATE TABLE IF NOT EXISTS documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  firm_id uuid NOT NULL REFERENCES firms ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES clients ON DELETE CASCADE,
  filename text NOT NULL,
  mime text NOT NULL,
  sha256 text NOT NULL,
  size integer NOT NULL,
  bytes bytea NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','ready','failed')),
  stage text,
  failed_stage text,
  error text,
  attempts integer NOT NULL DEFAULT 0,
  run_after timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz,
  lock_token text,
  page_count integer,
  extraction jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, sha256)
);
CREATE INDEX IF NOT EXISTS documents_queue ON documents (status, run_after);
CREATE TABLE IF NOT EXISTS pages (
  document_id uuid NOT NULL REFERENCES documents ON DELETE CASCADE,
  page_no integer NOT NULL,
  method text NOT NULL,
  text text NOT NULL,
  lines jsonb NOT NULL,
  PRIMARY KEY (document_id, page_no)
);
CREATE TABLE IF NOT EXISTS chunks (
  id bigserial PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES documents ON DELETE CASCADE,
  firm_id uuid NOT NULL,
  client_id uuid NOT NULL,
  seq integer NOT NULL,
  page_no integer NOT NULL,
  heading text NOT NULL DEFAULT '',
  doc_context text NOT NULL DEFAULT '',
  text text NOT NULL,
  tsv tsvector GENERATED ALWAYS AS (to_tsvector('english', doc_context || ' ' || heading || ' ' || text)) STORED
);
CREATE INDEX IF NOT EXISTS chunks_tsv ON chunks USING gin (tsv);
CREATE INDEX IF NOT EXISTS chunks_scope ON chunks (firm_id, client_id, document_id, seq);
CREATE TABLE IF NOT EXISTS messages (
  id bigserial PRIMARY KEY,
  client_id uuid NOT NULL REFERENCES clients ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  document_id uuid,
  question text NOT NULL,
  answer jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- A conversation is one chat thread of one user inside one client workspace.
CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES clients ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  title text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS conversations_owner ON conversations (client_id, user_id, updated_at DESC);
ALTER TABLE messages ADD COLUMN IF NOT EXISTS conversation_id uuid REFERENCES conversations ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS messages_conversation ON messages (conversation_id, id);
-- Questions asked before conversations existed are gathered into one thread each. Safe to repeat.
INSERT INTO conversations (client_id, user_id, title, created_at, updated_at)
  SELECT client_id, user_id, 'Earlier questions', min(created_at), max(created_at)
    FROM messages WHERE conversation_id IS NULL GROUP BY client_id, user_id;
UPDATE messages m SET conversation_id = c.id FROM conversations c
  WHERE m.conversation_id IS NULL AND c.client_id = m.client_id AND c.user_id = m.user_id AND c.title = 'Earlier questions';

CREATE TABLE IF NOT EXISTS search_cache (
  key text PRIMARY KEY,
  client_id uuid NOT NULL REFERENCES clients ON DELETE CASCADE,
  value jsonb NOT NULL,
  expires_at timestamptz NOT NULL
);

-- Supabase serves the public schema over its own REST API. With row level security on
-- and no policies, that API can read nothing; the server connects as the table owner.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE firms ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE search_cache ENABLE ROW LEVEL SECURITY;
