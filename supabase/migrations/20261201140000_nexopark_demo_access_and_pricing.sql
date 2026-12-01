alter table public.parking_lots
  add column if not exists is_demo boolean not null default false;

alter table public.profiles
  add column if not exists test_mode_enabled boolean not null default false,
  add column if not exists test_mode_expires_at timestamptz;

alter table public.parking_sessions
  add column if not exists pricing_config_snapshot jsonb not null default '{}'::jsonb;

create or replace function internal.get_user_role()
returns text
language sql
stable
security definer
set search_path to 'public'
as $function$
  select case
    when profile.role = 'employee'
      and coalesce(profile.test_mode_enabled, false)
      and (
        profile.test_mode_expires_at is null
        or profile.test_mode_expires_at > now()
      )
      and exists (
        select 1
        from public.parking_lots lot
        where lot.id = profile.parking_lot_id
          and lot.is_demo = true
      )
    then 'admin'
    else profile.role
  end
  from public.profiles profile
  where profile.id = auth.uid()
  limit 1;
$function$;

insert into public.parking_lots (
  name,
  nit,
  address,
  plan_id,
  capacity,
  allowed_vehicles,
  is_demo
)
select
  'NexoPark - Demo aislado',
  'DEMO-NEXOPARK-001',
  'Entorno de pruebas aislado',
  plan.id,
  100,
  '["motos", "carros", "bicicletas"]'::jsonb,
  true
from (
  select id
  from public.subscription_plans
  where name = 'Básico'
    and is_active = true
  order by created_at
  limit 1
) plan
where not exists (
  select 1
  from public.parking_lots
  where is_demo = true
);
