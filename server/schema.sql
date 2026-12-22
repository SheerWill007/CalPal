-- One row per person. `rev` numbers every change to their calendar.
create table if not exists calendars (
  user_id text primary key references "user"(id) on delete cascade,
  rev bigint not null default 0,
  next_at timestamptz,
  checked_at timestamptz not null default now(),
  feed_token text unique
);
create index if not exists calendars_next_at on calendars (next_at) where next_at is not null;

-- Tasks, projects, habits, notes and so on. A null `data` marks a deletion.
create table if not exists items (
  user_id text not null references "user"(id) on delete cascade,
  kind text not null,
  id text not null,
  data jsonb,
  rev bigint not null,
  primary key (user_id, kind, id)
);
create index if not exists items_changes on items (user_id, rev);

create table if not exists push_subs (
  endpoint text primary key,
  user_id text not null references "user"(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subs_user on push_subs (user_id);

create table if not exists shares (
  token text primary key,
  user_id text not null references "user"(id) on delete cascade,
  scope text not null check (scope in ('all', 'project', 'day')),
  target text,
  detail text not null check (detail in ('titles', 'busy')),
  created_at timestamptz not null default now()
);
create index if not exists shares_user on shares (user_id);

-- Stops a reminder going out twice when a run is retried.
create table if not exists sent (
  user_id text not null references "user"(id) on delete cascade,
  key text not null,
  at timestamptz not null default now(),
  primary key (user_id, key)
);

create table if not exists limits (key text primary key, hits int not null, until timestamptz not null);
