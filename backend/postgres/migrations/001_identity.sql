-- PostgreSQL foundation for the migration. Not yet wired into the application.
-- Identifiers retain the existing API's 24-character hexadecimal format.
CREATE TABLE users (
  id char(24) PRIMARY KEY CHECK (id ~ '^[0-9a-f]{24}$'),
  email text NOT NULL CHECK (email = lower(email)),
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'student', 'faculty')),
  name text NOT NULL,
  enrollment_id text,
  metadata jsonb,
  is_active boolean NOT NULL DEFAULT true,
  is_email_verified boolean NOT NULL DEFAULT false,
  faculty_status text CHECK (faculty_status IN ('pending', 'approved', 'rejected')),
  email_verification_token text,
  email_verification_token_expires timestamptz,
  password_reset_token text,
  password_reset_token_expires timestamptz,
  failed_login_attempts integer NOT NULL DEFAULT 0 CHECK (failed_login_attempts >= 0),
  locked_at timestamptz,
  last_login_at timestamptz,
  approved_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_unique UNIQUE (email)
);
CREATE INDEX users_role_faculty_status_idx ON users (role, faculty_status);

CREATE TABLE refresh_tokens (
  id char(24) PRIMARY KEY CHECK (id ~ '^[0-9a-f]{24}$'),
  user_id char(24) NOT NULL REFERENCES users(id),
  token text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_by_ip text,
  revoked_at timestamptz,
  revoked_by_ip text,
  replaced_by_token text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT refresh_tokens_user_token_unique UNIQUE (user_id, token)
);
CREATE INDEX refresh_tokens_expires_at_idx ON refresh_tokens (expires_at);
