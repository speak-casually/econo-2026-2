begin;

create or replace function public.set_open_date(p_group_id uuid, p_open_at timestamptz, p_round_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_round public.gift_rounds;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not public.is_service_open() then
    raise exception 'service_not_open';
  end if;
  perform 1 from public.groups where id = p_group_id for no key update;
  if public.group_leader(p_group_id) is distinct from auth.uid() then
    raise exception 'not_leader';
  end if;
  if p_open_at is null or p_open_at < now() or p_open_at > now() + interval '1 year' then
    raise exception 'invalid_open_date';
  end if;

  select * into v_round from public.gift_rounds where group_id = p_group_id order by open_at desc limit 1 for update;
  if p_round_id is not null then
    -- now()는 잠금을 기다리기 전의 시각이라, 기다리는 사이 열렸는지는 지금 시각으로 본다.
    if v_round.id is distinct from p_round_id or clock_timestamp() >= v_round.open_at
       or exists (select 1 from public.draws where round_id = v_round.id) then
      raise exception 'already_opened';
    end if;
    if p_open_at < v_round.open_at then
      if p_open_at < now() + interval '24 hours' then
        raise exception 'open_date_too_soon';
      end if;
    elsif p_open_at < now() + interval '10 minutes' then
      raise exception 'invalid_open_date';
    end if;
    update public.gift_rounds set open_at = p_open_at where id = v_round.id;
    return v_round.id;
  end if;
  if p_open_at < now() + interval '10 minutes' then
    raise exception 'invalid_open_date';
  end if;
  if now() < v_round.open_at then
    raise exception 'not_opened_yet';
  end if;

  if v_round.id is not null then
    perform public._draw_round(v_round.id);
  end if;
  insert into public.gift_rounds (group_id, open_at) values (p_group_id, p_open_at) returning * into v_round;
  return v_round.id;
end;
$$;
revoke execute on function public.set_open_date(uuid, timestamptz, uuid) from public, anon;
grant execute on function public.set_open_date(uuid, timestamptz, uuid) to authenticated;

commit;
