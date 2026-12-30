-- People log in with a username, always saved in small letters.
alter table public.users
  add column username text not null unique check (username ~ '^[a-z0-9._-]{3,30}$');

-- Adding or changing a user is written in the log too.
alter table public.activity_log drop constraint activity_log_area_check;
alter table public.activity_log add constraint activity_log_area_check
  check (area in ('Products', 'Sales', 'Buying', 'Payments', 'Exports', 'Users'));
