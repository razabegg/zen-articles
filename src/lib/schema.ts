/** The whole database. Created automatically on first use, so a new site needs no migration step. Additive only. */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS za_settings (
  key text PRIMARY KEY CHECK (key ~ '^[a-z_]{2,40}$'),
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Verified facts about the business: the only facts an article may state.
CREATE TABLE IF NOT EXISTS za_facts (
  id bigserial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('service','area','price','phone','fact','source')),
  label text NOT NULL CHECK (length(label) BETWEEN 1 AND 200),
  value text NOT NULL DEFAULT '' CHECK (length(value) <= 1000),
  url text CHECK (url IS NULL OR url ~ '^https://'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS za_topics (
  id bigserial PRIMARY KEY,
  query text NOT NULL UNIQUE,
  category text NOT NULL DEFAULT 'other',
  score int NOT NULL DEFAULT 0,
  seeds text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','drafted','skipped')),
  article_id bigint,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS za_articles (
  id bigserial PRIMARY KEY,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text NOT NULL,
  seo_title text,
  meta_description text,
  category text NOT NULL DEFAULT 'other',
  intro text NOT NULL DEFAULT '',
  body_md text NOT NULL DEFAULT '',
  faqs jsonb NOT NULL DEFAULT '[]',
  source_urls text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  review jsonb,
  confirmed boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  published_to jsonb NOT NULL DEFAULT '[]',
  source text NOT NULL DEFAULT 'manual',
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE za_articles ADD COLUMN IF NOT EXISTS format text NOT NULL DEFAULT 'guide';
CREATE INDEX IF NOT EXISTS za_articles_status_idx ON za_articles(status, published_at DESC);

CREATE TABLE IF NOT EXISTS za_events (
  id bigserial PRIMARY KEY,
  article_id bigint,
  action text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS za_events_article_idx ON za_events(article_id, created_at DESC);

CREATE TABLE IF NOT EXISTS za_runs (
  day date NOT NULL,
  tries int NOT NULL DEFAULT 0,
  PRIMARY KEY (day)
);
`;
