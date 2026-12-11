-- Valou : synchronisation des plans (module Plan & travaux) entre le téléphone et le PC
-- À coller UNE fois dans Supabase → SQL Editor → Run.
--
-- Chaque plan synchronisé a un code secret (un long code au hasard, dans le lien « 🔄 Synchroniser »).
-- Personne ne peut lister les plans : on ne lit ou n'écrit un plan qu'en donnant son code exact.

create table if not exists public.valou_plans_synchro (
  code text primary key check (length(code) >= 24),
  plan jsonb not null,
  photos jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.valou_plans_synchro enable row level security;
-- aucune règle d'accès direct : on passe uniquement par les deux fonctions ci-dessous
revoke all on public.valou_plans_synchro from anon, authenticated;

-- lire un plan : sa version, le plan, et les photos que l'appareil n'a pas encore
create or replace function public.valou_plan_lire(p_code text, p_connues text[] default '{}')
  returns jsonb language sql stable security definer set search_path = public
  as $$
    select jsonb_build_object(
      'version', s.version,
      'plan', s.plan,
      'photos', coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(s.photos) e where not (e.key = any(coalesce(p_connues, '{}')))), '{}'::jsonb)
    )
    from public.valou_plans_synchro s
    where s.code = p_code and length(p_code) >= 24
  $$;

-- écrire un plan : accepté seulement si l'appareil partait de la dernière version (p_base) ;
-- renvoie la nouvelle version, ou null si l'autre appareil a enregistré entre-temps
create or replace function public.valou_plan_ecrire(p_code text, p_plan jsonb, p_photos jsonb default '{}'::jsonb, p_base integer default 0)
  returns integer language plpgsql security definer set search_path = public
  as $$
  declare v integer;
  begin
    if length(p_code) < 24 then return null; end if;
    insert into public.valou_plans_synchro as s (code, plan, photos, version)
      values (p_code, p_plan, coalesce(p_photos, '{}'::jsonb), 1)
      on conflict (code) do update
        set plan = excluded.plan,
            photos = s.photos || excluded.photos,
            version = s.version + 1,
            updated_at = now()
        where s.version = p_base
      returning version into v;
    return v;
  end $$;

revoke all on function public.valou_plan_lire(text, text[]) from public;
revoke all on function public.valou_plan_ecrire(text, jsonb, jsonb, integer) from public;
grant execute on function public.valou_plan_lire(text, text[]) to anon, authenticated;
grant execute on function public.valou_plan_ecrire(text, jsonb, jsonb, integer) to anon, authenticated;
