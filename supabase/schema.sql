-- Shared budget tracker — run in Supabase Dashboard → SQL → New query
-- Tables
create table public.entries (
  id bigint generated always as identity primary key,
  amount numeric(12, 2) not null check (amount > 0),
  description text not null,
  category text not null check (category in (
    'Groceries', 'Takeout', 'Entertainment', 'Fuel', 'Tolls', 'Misc'
  )),
  spent_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index entries_spent_on_idx on public.entries (spent_on desc);

create table public.category_limits (
  category text primary key check (category in (
    'Groceries', 'Takeout', 'Entertainment', 'Fuel', 'Tolls', 'Misc'
  )),
  limit_amount numeric(12, 2) not null default 0 check (limit_amount >= 0),
  updated_at timestamptz not null default now()
);

insert into public.category_limits (category, limit_amount) values
  ('Groceries', 0),
  ('Takeout', 0),
  ('Entertainment', 0),
  ('Fuel', 0),
  ('Tolls', 0),
  ('Misc', 0)
on conflict (category) do nothing;

-- updated_at maintenance
create or replace function public.budget_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger entries_set_updated_at
  before update on public.entries
  for each row execute function public.budget_set_updated_at();

create trigger category_limits_set_updated_at
  before update on public.category_limits
  for each row execute function public.budget_set_updated_at();

-- RLS: fully open to anon (shared board; no auth)
alter table public.entries enable row level security;
alter table public.category_limits enable row level security;

create policy "entries_select_all" on public.entries
  for select using (true);

create policy "entries_insert_all" on public.entries
  for insert with check (true);

create policy "entries_update_all" on public.entries
  for update using (true) with check (true);

create policy "entries_delete_all" on public.entries
  for delete using (true);

create policy "limits_select_all" on public.category_limits
  for select using (true);

create policy "limits_update_all" on public.category_limits
  for update using (true) with check (true);

-- Inserts not required for limits after seed; omit insert policy to reduce accidental new rows.
