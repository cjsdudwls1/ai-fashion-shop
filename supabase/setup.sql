-- =====================================================================
-- 패션샵 전체 DB 세팅 스크립트 (한 번에 실행)
-- ---------------------------------------------------------------------
-- 사용법: Supabase 대시보드 → SQL Editor → 이 파일 내용 전체 붙여넣기 → Run
--
-- * 새 프로젝트(빈 DB)와 기존 DB 모두에서 안전하게 실행되도록 작성됨
--   (IF NOT EXISTS / CREATE OR REPLACE 사용, 여러 번 실행해도 OK)
-- * 기존 colors/sizes(색상·사이즈 따로) 재고 → variants(색상×사이즈 조합) 재고로 자동 변환
-- * AI 관련 컬럼은 삭제하지 않고 그대로 둠 (데이터 보존). 필요 시 맨 아래 주석 참고
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. 회원 프로필 / 배송지
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid references auth.users not null primary key,
  username text unique,
  full_name text,
  phone_number text,
  avatar_url text,
  is_setup_finished boolean default false,
  updated_at timestamptz
);
alter table public.profiles add column if not exists role text not null default 'user';
alter table public.profiles enable row level security;

drop policy if exists "Public profiles are viewable by everyone." on public.profiles;
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id);
drop policy if exists "Users can insert their own profile." on public.profiles;
create policy "Users can insert their own profile." on public.profiles
  for insert with check (auth.uid() = id);
drop policy if exists "Users can update own profile." on public.profiles;
create policy "Users can update own profile." on public.profiles
  for update using (auth.uid() = id);

-- [보안] 일반 사용자가 자기 role 을 admin 으로 바꾸는 것 차단
create or replace function public.protect_profile_role()
returns trigger language plpgsql as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.role := 'user';
    elsif new.role is distinct from old.role then
      new.role := old.role;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role
  before insert or update on public.profiles
  for each row execute procedure public.protect_profile_role();

create table if not exists public.addresses (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) not null,
  address_name text,
  recipient_name text,
  recipient_phone text,
  zonecode text,
  road_address text not null,
  detail_address text,
  is_default boolean default false,
  created_at timestamptz default now() not null
);
alter table public.addresses enable row level security;
drop policy if exists "Users can view their own addresses." on public.addresses;
create policy "Users can view their own addresses." on public.addresses for select using (auth.uid() = user_id);
drop policy if exists "Users can insert their own addresses." on public.addresses;
create policy "Users can insert their own addresses." on public.addresses for insert with check (auth.uid() = user_id);
drop policy if exists "Users can update their own addresses." on public.addresses;
create policy "Users can update their own addresses." on public.addresses for update using (auth.uid() = user_id);
drop policy if exists "Users can delete their own addresses." on public.addresses;
create policy "Users can delete their own addresses." on public.addresses for delete using (auth.uid() = user_id);

-- 회원가입 시 프로필 자동 생성
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone_number, avatar_url)
  values (
    new.id,
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'phone_number',
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 이전 버전의 username 길이 제약(3자 이상) 때문에 짧은 이름 가입이 실패하던 문제 제거
alter table public.profiles drop constraint if exists username_length;

-- ---------------------------------------------------------------------
-- 2. 상품
--    variants = [{"color":"블랙","size":"M","stock":10}, ...]
--    (색상 없는 상품은 color = '', 사이즈 없는 상품은 size = '')
-- ---------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
alter table public.products add column if not exists description text;
alter table public.products add column if not exists price integer not null default 0;
alter table public.products add column if not exists original_price integer;
alter table public.products add column if not exists category text;
alter table public.products add column if not exists gender text default 'unisex';
alter table public.products add column if not exists fabric text;
alter table public.products add column if not exists image_url text;
alter table public.products add column if not exists gallery_images jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists variants jsonb not null default '[]'::jsonb;
alter table public.products add column if not exists is_active boolean not null default true;
alter table public.products add column if not exists updated_at timestamptz default now();
alter table public.products add column if not exists deleted_at timestamptz;

-- 예전(AI 버전) 컬럼 중 NOT NULL 인데 기본값 없는 컬럼 → NULL 허용 (새 상품 등록 시 오류 방지)
do $$
declare r record;
begin
  for r in
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'products'
      and is_nullable = 'NO' and column_default is null
      and column_name not in ('id', 'name')
  loop
    execute format('alter table public.products alter column %I drop not null', r.column_name);
  end loop;
end $$;

-- 예전 운영 DB 는 products.id 가 text('prod_<uuid>') 이고 기본값이 없음
-- → 관리자 새 상품 등록이 막히지 않도록 같은 형식의 기본값을 넣어 준다 (uuid 컬럼이면 건드리지 않음)
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'products' and column_name = 'id'
               and data_type = 'text' and column_default is null) then
    alter table public.products alter column id set default ('prod_' || gen_random_uuid()::text);
  end if;
end $$;

-- 기존 colors / sizes 재고 → variants 로 1회 변환
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='products' and column_name='colors')
     and exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='products' and column_name='sizes') then
    update public.products p
    set variants = coalesce((
      select jsonb_agg(v) from (
        -- 색상 × 사이즈 (둘 중 작은 수량)
        select jsonb_build_object('color', c->>'color', 'size', s->>'size',
               'stock', least(coalesce((c->>'quantity')::int,0), coalesce((s->>'quantity')::int,0))) v
        from jsonb_array_elements(coalesce(p.colors,'[]'::jsonb)) c,
             jsonb_array_elements(coalesce(p.sizes,'[]'::jsonb)) s
        union all
        -- 색상만
        select jsonb_build_object('color', c->>'color', 'size', '', 'stock', coalesce((c->>'quantity')::int,0))
        from jsonb_array_elements(coalesce(p.colors,'[]'::jsonb)) c
        where jsonb_array_length(coalesce(p.sizes,'[]'::jsonb)) = 0
        union all
        -- 사이즈만
        select jsonb_build_object('color', '', 'size', s->>'size', 'stock', coalesce((s->>'quantity')::int,0))
        from jsonb_array_elements(coalesce(p.sizes,'[]'::jsonb)) s
        where jsonb_array_length(coalesce(p.colors,'[]'::jsonb)) = 0
      ) t
    ), '[{"color":"","size":"","stock":0}]'::jsonb)
    where p.variants is null or p.variants = '[]'::jsonb;
  end if;
end $$;

alter table public.products enable row level security;
drop policy if exists "Public Read (SELECT)" on public.products;
create policy "Public Read (SELECT)" on public.products for select using (true);

-- ---------------------------------------------------------------------
-- 3. 주문
-- ---------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'payment_confirming',
  total_amount integer not null default 0,
  shipping_name text,
  shipping_phone text,
  shipping_address text,
  shipping_memo text,
  depositor_name text,
  guest_order_code text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.orders add column if not exists items_amount integer;
alter table public.orders add column if not exists shipping_fee integer default 0;
alter table public.orders add column if not exists order_name text;
alter table public.orders add column if not exists payment_method text default 'bank_transfer';
alter table public.orders add column if not exists payment_id text;
alter table public.orders add column if not exists pg_provider text;
alter table public.orders add column if not exists pg_transaction_id text;
alter table public.orders add column if not exists paid_at timestamptz;
alter table public.orders add column if not exists tracking_company text;
alter table public.orders add column if not exists tracking_number text;
alter table public.orders add column if not exists shipped_at timestamptz;
alter table public.orders add column if not exists delivered_at timestamptz;
alter table public.orders add column if not exists cancelled_at timestamptz;
alter table public.orders add column if not exists cancel_reason text;
alter table public.orders add column if not exists refunded boolean not null default false;
alter table public.orders add column if not exists admin_memo text;
alter table public.orders add column if not exists stock_restored boolean not null default false;
alter table public.orders add column if not exists depositor_name text;
create index if not exists orders_payment_id_idx on public.orders(payment_id);
create index if not exists orders_status_idx on public.orders(status);
create index if not exists orders_created_at_idx on public.orders(created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id text,
  product_title text,
  quantity integer not null default 1,
  price_at_purchase integer not null default 0,
  item_option jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);
alter table public.order_items add column if not exists product_image text;

-- [보안] 주문은 서버(service role)만 쓰고, 회원은 자기 주문만 조회 가능.
--        기존에 어떤 정책이 있었든 전부 지우고 다시 만든다 (비회원 조회는 서버 API로 처리).
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('orders', 'order_items')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
create policy "Users read own orders" on public.orders
  for select using (auth.uid() is not null and auth.uid() = user_id);
create policy "Users read own order items" on public.order_items
  for select using (exists (select 1 from public.orders o
                            where o.id = order_id and o.user_id = auth.uid()));

-- ---------------------------------------------------------------------
-- 4. 재고 변동 기록
-- ---------------------------------------------------------------------
create table if not exists public.stock_logs (
  id bigint generated always as identity primary key,
  product_id text,
  product_name text,
  color text,
  size text,
  change integer not null,        -- +입고 / -출고
  stock_after integer,
  reason text not null,           -- order | cancel | adjust | edit
  order_id uuid,
  memo text,
  created_at timestamptz not null default now()
);
create index if not exists stock_logs_created_idx on public.stock_logs(created_at desc);

-- 상품 ID 는 uuid 와 'prod_<uuid>'(예전 상품) 가 섞여 있으므로 product_id 는 text 로 통일
-- (uuid → text 변환은 값이 그대로 보존됨, 기존 주문 데이터 안전)
do $$
declare r record;
begin
  for r in select table_name from information_schema.columns
           where table_schema = 'public' and table_name in ('order_items', 'stock_logs')
             and column_name = 'product_id' and data_type = 'uuid'
  loop
    execute format('alter table public.%I alter column product_id type text using product_id::text', r.table_name);
  end loop;
end $$;
alter table public.stock_logs enable row level security;

-- ---------------------------------------------------------------------
-- 5. 쇼핑몰 설정 (관리자 화면 > 설정 에서 수정)
-- ---------------------------------------------------------------------
create table if not exists public.shop_settings (
  id integer primary key default 1 check (id = 1),
  shipping_fee integer not null default 3000,
  free_shipping_threshold integer not null default 50000,
  bank_name text,
  bank_account text,
  bank_holder text,
  notice text,
  updated_at timestamptz default now()
);
insert into public.shop_settings (id) values (1) on conflict (id) do nothing;
alter table public.shop_settings enable row level security;

-- ---------------------------------------------------------------------
-- 6. 상품 이미지 저장소 (Supabase Storage, 공개 읽기)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

-- ---------------------------------------------------------------------
-- 7. 주문 생성 (재고 확인 + 차감 + 주문 저장을 한 트랜잭션으로)
--    재고가 하나라도 부족하면 전부 취소됨 → 초과판매 방지
-- ---------------------------------------------------------------------
create or replace function public.create_order(p_order jsonb, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  item jsonb;
  v_variants jsonb;
  v_name text;
  v_idx int;
  v_stock int;
  v_qty int;
begin
  insert into orders (
    user_id, status, total_amount, items_amount, shipping_fee, order_name,
    shipping_name, shipping_phone, shipping_address, shipping_memo,
    depositor_name, guest_order_code, payment_method, payment_id
  ) values (
    nullif(p_order->>'user_id','')::uuid,
    p_order->>'status',
    (p_order->>'total_amount')::int,
    (p_order->>'items_amount')::int,
    (p_order->>'shipping_fee')::int,
    p_order->>'order_name',
    p_order->>'shipping_name',
    p_order->>'shipping_phone',
    p_order->>'shipping_address',
    nullif(p_order->>'shipping_memo',''),
    nullif(p_order->>'depositor_name',''),
    p_order->>'guest_order_code',
    p_order->>'payment_method',
    nullif(p_order->>'payment_id','')
  ) returning id into v_order_id;

  for item in select * from jsonb_array_elements(p_items) loop
    v_qty := (item->>'quantity')::int;
    if v_qty is null or v_qty <= 0 then
      raise exception '수량이 올바르지 않습니다.';
    end if;

    select variants, name into v_variants, v_name
    from products
    where id::text = item->>'product_id' and deleted_at is null and is_active
    for update;
    if not found then
      raise exception '판매 중이 아닌 상품이 있습니다: %', item->>'product_title';
    end if;

    select (ord - 1)::int into v_idx
    from jsonb_array_elements(v_variants) with ordinality as e(val, ord)
    where coalesce(e.val->>'color','') = coalesce(item->>'color','')
      and coalesce(e.val->>'size','') = coalesce(item->>'size','')
    limit 1;
    if v_idx is null then
      raise exception '선택한 옵션을 찾을 수 없습니다: %', v_name;
    end if;

    v_stock := coalesce((v_variants->v_idx->>'stock')::int, 0);
    if v_stock < v_qty then
      raise exception '재고 부족: % (%) - 남은 수량 %개', v_name,
        trim(both ' /' from concat_ws(' / ', nullif(item->>'color',''), nullif(item->>'size',''))), v_stock;
    end if;

    v_variants := jsonb_set(v_variants, array[v_idx::text, 'stock'], to_jsonb(v_stock - v_qty));
    update products set variants = v_variants, updated_at = now()
    where id::text = item->>'product_id';

    insert into order_items (order_id, product_id, product_title, product_image, quantity, price_at_purchase, item_option)
    values (
      v_order_id, item->>'product_id', item->>'product_title', item->>'product_image',
      v_qty, (item->>'price')::int,
      jsonb_build_object('color', nullif(item->>'color',''), 'size', nullif(item->>'size',''))
    );

    insert into stock_logs (product_id, product_name, color, size, change, stock_after, reason, order_id)
    values (item->>'product_id', v_name, item->>'color', item->>'size', -v_qty, v_stock - v_qty, 'order', v_order_id);
  end loop;

  return jsonb_build_object('order_id', v_order_id);
end;
$$;

-- ---------------------------------------------------------------------
-- 8. 주문 취소 + 재고 복구 (중복 실행해도 재고는 한 번만 복구)
-- ---------------------------------------------------------------------
create or replace function public.cancel_order(p_order_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order orders%rowtype;
  it record;
  v_variants jsonb;
  v_name text;
  v_idx int;
  v_stock int;
begin
  select * into v_order from orders where id = p_order_id for update;
  if not found then
    raise exception '주문을 찾을 수 없습니다.';
  end if;
  if v_order.status = 'cancelled' then
    return jsonb_build_object('success', true, 'already', true, 'previous_status', v_order.status);
  end if;

  if not v_order.stock_restored then
    for it in select * from order_items where order_id = p_order_id loop
      select variants, name into v_variants, v_name from products where id::text = it.product_id::text for update;
      if found then
        select (ord - 1)::int into v_idx
        from jsonb_array_elements(v_variants) with ordinality as e(val, ord)
        where coalesce(e.val->>'color','') = coalesce(it.item_option->>'color','')
          and coalesce(e.val->>'size','') = coalesce(it.item_option->>'size','')
        limit 1;
        if v_idx is not null then
          v_stock := coalesce((v_variants->v_idx->>'stock')::int, 0) + it.quantity;
          v_variants := jsonb_set(v_variants, array[v_idx::text, 'stock'], to_jsonb(v_stock));
          update products set variants = v_variants, updated_at = now() where id::text = it.product_id::text;
          insert into stock_logs (product_id, product_name, color, size, change, stock_after, reason, order_id)
          values (it.product_id::text, v_name, it.item_option->>'color', it.item_option->>'size', it.quantity, v_stock, 'cancel', p_order_id);
        end if;
      end if;
      v_idx := null;
    end loop;
  end if;

  update orders
  set status = 'cancelled', cancelled_at = now(), cancel_reason = p_reason,
      stock_restored = true, updated_at = now()
  where id = p_order_id;

  return jsonb_build_object('success', true, 'already', false, 'previous_status', v_order.status);
end;
$$;

-- ---------------------------------------------------------------------
-- 9. 재고 수량 직접 설정 (관리자 재고관리 화면)
-- ---------------------------------------------------------------------
drop function if exists public.set_variant_stock(uuid, text, text, int, text);
create or replace function public.set_variant_stock(
  p_product_id text, p_color text, p_size text, p_stock int, p_memo text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_variants jsonb;
  v_name text;
  v_idx int;
  v_old int;
begin
  if p_stock < 0 then
    raise exception '재고는 0 이상이어야 합니다.';
  end if;
  select variants, name into v_variants, v_name from products where id::text = p_product_id for update;
  if not found then
    raise exception '상품을 찾을 수 없습니다.';
  end if;
  select (ord - 1)::int into v_idx
  from jsonb_array_elements(v_variants) with ordinality as e(val, ord)
  where coalesce(e.val->>'color','') = coalesce(p_color,'')
    and coalesce(e.val->>'size','') = coalesce(p_size,'')
  limit 1;
  if v_idx is null then
    raise exception '옵션을 찾을 수 없습니다.';
  end if;
  v_old := coalesce((v_variants->v_idx->>'stock')::int, 0);
  if v_old = p_stock then
    return jsonb_build_object('success', true, 'stock', p_stock);
  end if;
  v_variants := jsonb_set(v_variants, array[v_idx::text, 'stock'], to_jsonb(p_stock));
  update products set variants = v_variants, updated_at = now() where id::text = p_product_id;
  insert into stock_logs (product_id, product_name, color, size, change, stock_after, reason, memo)
  values (p_product_id, v_name, p_color, p_size, p_stock - v_old, p_stock, 'adjust', p_memo);
  return jsonb_build_object('success', true, 'stock', p_stock);
end;
$$;

-- 위 함수들은 서버(service role)에서만 호출하도록 일반 사용자 실행권한 회수
revoke execute on function public.create_order(jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.cancel_order(uuid, text) from public, anon, authenticated;
revoke execute on function public.set_variant_stock(text, text, text, int, text) from public, anon, authenticated;

-- 예전 버전에 남아 있는 complete_order 함수(현재 코드에서 안 씀): 일반 사용자 실행권한 회수
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = 'complete_order'
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;
drop function if exists public.deduct_stock(jsonb);

-- =====================================================================
-- [마지막 단계] 관리자 계정 지정 — 사이트에서 회원가입 한 뒤 아래 실행
--   (이메일을 실제 관리자 이메일로 바꿔서 실행)
--
-- update public.profiles set role = 'admin'
-- where id = (select id from auth.users where email = '관리자이메일@example.com');
-- =====================================================================

-- (선택) 예전 AI 기능 데이터 정리 — 완전히 필요 없을 때만 실행
-- drop table if exists public.product_ai_media;
-- alter table public.products drop column if exists video_url, drop column if exists audio_url,
--   drop column if exists video_status, drop column if exists video_error_reason,
--   drop column if exists kling_task_id, drop column if exists tryon_image_url,
--   drop column if exists display_image_url, drop column if exists media_generation_type,
--   drop column if exists narration_text, drop column if exists video_model,
--   drop column if exists video_started_at;
