-- BE-17 follow-up: 20261210001350_sender_privacy limits client reads of gift_boxes to a column list,
-- and the BE-17 columns were added after it without a grant, so reading faces returned 42501.
grant select (faces, size_w, size_d, size_h, spot_x, spot_y) on public.gift_boxes to anon, authenticated;
