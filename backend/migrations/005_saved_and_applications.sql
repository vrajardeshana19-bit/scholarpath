-- Migration 005: Saved Schemes and Applications Tracker

-- 1. Saved Schemes Table
CREATE TABLE IF NOT EXISTS saved_schemes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scheme_slug VARCHAR(255) NOT NULL,
  note TEXT,
  status VARCHAR(50) NOT NULL DEFAULT 'Interested'
    CHECK (status IN ('Interested', 'Preparing', 'Applied', 'Submitted', 'Awaiting result', 'Completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, scheme_slug)
);

CREATE INDEX IF NOT EXISTS idx_saved_schemes_user_id ON saved_schemes(user_id);

-- 2. Applications Tracker Table
CREATE TABLE IF NOT EXISTS applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scheme_slug VARCHAR(255) NOT NULL,
  stage VARCHAR(100) NOT NULL DEFAULT 'Submitted'
    CHECK (stage IN ('Submitted', 'Institute verification', 'District/State verification', 'Sanction', 'Payment')),
  notes TEXT,
  stage_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  stage_entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, scheme_slug)
);

CREATE INDEX IF NOT EXISTS idx_applications_user_id ON applications(user_id);
