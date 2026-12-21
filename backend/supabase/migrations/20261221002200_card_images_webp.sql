-- 카드 그림을 WebP로도 받는다. 같은 그림이 PNG 136KB에서 WebP(품질 0.9) 약 28KB가 되어,
-- 12/25 개봉 때 집 회선이 내보내는 그림 양이 준다. 이미 올라간 PNG와, WebP를 못 만드는
-- 옛 Safari가 올리는 PNG는 그대로 받는다. 경로·크기 검사는 확장자 말고는 그대로다.

update storage.buckets set allowed_mime_types = array['image/png', 'image/webp'] where id = 'card-images';

create or replace function public.is_own_card_image_path(p_path text) returns boolean
  language sql stable
  set search_path = ''
as $$
  select p_path ~ ('^' || auth.uid()::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|webp)$');
$$;

create or replace function public.is_card_image_metadata(p_metadata jsonb) returns boolean
  language sql immutable
  set search_path = ''
as $$
  select coalesce(p_metadata ->> 'mimetype', 'image/png') in ('image/png', 'image/webp')
     and coalesce((p_metadata ->> 'size')::bigint, 0) <= 2097152;
$$;
