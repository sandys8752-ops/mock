-- For the public CampusConnect demo only. The three IDs identify a booking,
-- but do not authenticate the caller. Do not grant general DELETE access.
begin;

create or replace function public.campus_cancel_registration(
    p_registration_id uuid, p_user_id uuid, p_event_id uuid
)
returns table (id uuid, user_id uuid, event_id uuid)
language sql
security definer
set search_path = ''
as $cancel$
    delete from public.registrations as r
    where r.id = p_registration_id
      and r.user_id = p_user_id
      and r.event_id = p_event_id
    returning r.id, r.user_id, r.event_id;
$cancel$;

revoke all on function public.campus_cancel_registration(uuid, uuid, uuid)
    from public, anon, authenticated;
grant execute on function public.campus_cancel_registration(uuid, uuid, uuid)
    to anon;
notify pgrst, 'reload schema';
commit;
