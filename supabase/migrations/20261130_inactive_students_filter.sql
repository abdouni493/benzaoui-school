-- ---------------------------------------------------------------------------
-- Élèves inactifs : ceux qui ne se sont plus présentés depuis N jours.
--
-- L'application ne garde en mémoire que les présences DU JOUR (le reste est lu
-- à la demande, fiche par fiche). Pour répondre à « qui ne s'est pas présenté
-- depuis 10/15 jours ? » il faut donc interroger la base : pour chaque élève,
-- la DERNIÈRE présence réelle (présent ou en retard), puis ne garder que ceux
-- dont cette date est antérieure à la coupure — ou qui n'ont jamais été
-- présents.
--
-- Lecture seule : la fonction ne touche à aucun solde. Réservée à l'admin et à
-- la réception, comme les autres RPC du guichet.
-- ---------------------------------------------------------------------------

create or replace function public.inactive_students(p_days integer)
returns table(sid uuid, last_present timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role user_role := public.current_role();
  v_cutoff timestamptz := now() - make_interval(days => greatest(coalesce(p_days, 0), 0));
begin
  if v_role is null or v_role not in ('admin', 'reception') then
    raise exception 'Accès refusé.';
  end if;

  return query
  select s.id,
         max(a.occurred_at) filter (where a.status in ('present', 'late'))
  from public.students s
  left join public.attendance a on a.student_id = s.id
  group by s.id
  having max(a.occurred_at) filter (where a.status in ('present', 'late')) is null
      or max(a.occurred_at) filter (where a.status in ('present', 'late')) < v_cutoff;
end;
$$;

revoke execute on function public.inactive_students(integer) from public, anon;
grant execute on function public.inactive_students(integer) to authenticated;
