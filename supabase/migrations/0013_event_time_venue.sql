-- 0013 — event starts at 1:00 pm; venue and address left unannounced
--
-- The tenth edition begins at 1:00 pm WAT (13:00). The venue and street
-- address are not confirmed yet, so the seed row is cleared — the public site,
-- passes, PDFs and emails show "Venue to be announced" / "Address to be
-- announced" instead of inventing a location.

update public.events
set event_date = '2027-05-22T13:00:00+01:00',
    venue = '',
    address = ''
where slug = 'art-fiesta-at-10';
