CREATE TABLE oauth_state (id TEXT PRIMARY KEY, payload TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE oauth_grant (id TEXT PRIMARY KEY, payload TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE access_token (id TEXT PRIMARY KEY, owner TEXT NOT NULL, resource TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE draft (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL,
  version INTEGER NOT NULL, digest TEXT NOT NULL,
  approval_version INTEGER, approval_digest TEXT, approval_expires INTEGER,
  request_hash TEXT NOT NULL, expires INTEGER NOT NULL
);
