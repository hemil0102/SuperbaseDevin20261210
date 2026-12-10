-- Family can send a YouTube trot video inside a message.
alter table public.messages
  add column video_id text check (video_id ~ '^[A-Za-z0-9_-]{11}$');
