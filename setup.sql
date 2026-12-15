-- =====================================================================
-- Chạy file này MỘT LẦN trong Supabase: SQL Editor -> New query -> dán -> Run
--
-- Phân quyền (kiểm tra ngay trên máy chủ, không lách được bằng cách gửi link):
--   admin   : xem + sửa tất cả, tạo tháng mới, thêm/xóa/sắp xếp slide, cấp quyền cho người khác
--   editor  : xem tất cả, chỉ sửa được các slide thuộc "phần" được giao (VD: phaco, optical, plan-mkt)
--   viewer  : chỉ xem
--   pending : mới tạo tài khoản, chưa thấy gì cho tới khi admin cấp quyền
-- Người đăng nhập đầu tiên của dự án tự thành admin.
-- =====================================================================

-- 1) Hồ sơ người dùng ------------------------------------------------
create table if not exists public.profiles (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  email     text,
  role      text not null default 'pending' check (role in ('pending','viewer','editor','admin')),
  sections  text[] not null default '{}'
);
alter table public.profiles enable row level security;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where user_id = auth.uid()), 'pending')
$$;
create or replace function public.my_sections() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select sections from public.profiles where user_id = auth.uid()), '{}')
$$;

drop policy if exists "profiles_select" on public.profiles;
drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated
  using (user_id = auth.uid() or public.my_role() = 'admin');
create policy "profiles_update" on public.profiles for update to authenticated
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

-- Tài khoản mới -> tự có hồ sơ. Người đầu tiên = admin, các người sau = pending.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id, email, role)
  values (new.id, new.email,
          case when exists (select 1 from public.profiles where role = 'admin') then 'pending' else 'admin' end)
  on conflict (user_id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Nếu đã tạo sẵn tài khoản trước khi chạy file này: bổ sung hồ sơ (người tạo sớm nhất = admin)
insert into public.profiles (user_id, email, role)
select u.id, u.email,
       case when u.id = (select id from auth.users order by created_at limit 1)
             and not exists (select 1 from public.profiles where role = 'admin') then 'admin' else 'pending' end
from auth.users u
on conflict (user_id) do nothing;

-- 2) Báo cáo theo tháng ----------------------------------------------
create table if not exists public.reports (
  month       text primary key check (month ~ '^\d{4}-\d{2}$'),   -- ví dụ 2026-12
  data        jsonb not null,                                      -- toàn bộ slide của tháng đó
  updated_at  timestamptz not null default now(),
  updated_by  text
);
alter table public.reports enable row level security;

drop policy if exists "reports_select" on public.reports;
drop policy if exists "reports_insert" on public.reports;
drop policy if exists "reports_update" on public.reports;
drop policy if exists "reports_public_read" on public.reports;
create policy "reports_select" on public.reports for select to authenticated
  using (public.my_role() in ('admin','editor','viewer'));
create policy "reports_insert" on public.reports for insert to authenticated
  with check (public.my_role() = 'admin');
create policy "reports_update" on public.reports for update to authenticated
  using (public.my_role() in ('admin','editor')) with check (public.my_role() in ('admin','editor'));
-- (không có policy delete: không ai xóa được tháng qua web)

-- Bảo vệ cấp slide: editor chỉ được đổi các slide có tag thuộc phần được giao
create or replace function public.reports_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r text := public.my_role();
  secs text[] := public.my_sections();
  n int; i int; o jsonb; nw jsonb; t text; ok boolean; a text;
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.jwt() ->> 'email', new.updated_by);
  if tg_op = 'INSERT' then
    if r <> 'admin' then raise exception 'Chỉ quản trị viên được tạo tháng mới'; end if;
    return new;
  end if;
  if r = 'admin' then return new; end if;
  if r <> 'editor' then raise exception 'Bạn không có quyền sửa'; end if;
  if new.month <> old.month then raise exception 'Không được đổi tháng'; end if;
  if jsonb_typeof(new.data -> 'slides') <> 'array' then raise exception 'Dữ liệu không hợp lệ'; end if;
  n := jsonb_array_length(old.data -> 'slides');
  if jsonb_array_length(new.data -> 'slides') <> n then raise exception 'Bạn không được thêm hoặc xóa slide'; end if;
  if (new.data - 'slides') is distinct from (old.data - 'slides') then raise exception 'Bạn không được sửa cấu hình chung của báo cáo'; end if;
  for i in 0 .. n - 1 loop
    o  := old.data -> 'slides' -> i;
    nw := new.data -> 'slides' -> i;
    if o is distinct from nw then
      t := coalesce(o ->> 'tag', '');
      ok := false;
      foreach a in array secs loop
        if t <> '' and (t = a or t like a || '-%') then ok := true; end if;
      end loop;
      if not ok or coalesce(nw ->> 'tag','') <> t or coalesce(nw ->> 'layout','') <> coalesce(o ->> 'layout','') then
        raise exception 'Bạn không có quyền sửa slide % (phần: %)', i + 1, coalesce(nullif(t,''), 'chung');
      end if;
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists trg_touch_reports on public.reports;
drop trigger if exists trg_reports_guard on public.reports;
create trigger trg_reports_guard before insert or update on public.reports
  for each row execute function public.reports_guard();

-- 3) Quyền truy cập API (cần khi tùy chọn "Grant API access to new tables automatically" đang TẮT) ----
grant usage on schema public to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update on public.reports to authenticated;
grant execute on function public.my_role() to authenticated;
grant execute on function public.my_sections() to authenticated;
revoke all on public.profiles from anon;
revoke all on public.reports from anon;
