-- 0014 — restore the FUPRE address
--
-- The event address is FUPRE, Effurun. The specific venue stays blank until it
-- is confirmed, so the site announces "Venue to be announced" but shows the
-- FUPRE address, footer line, passes, PDFs, emails and directions again.

update public.events
set address = 'FUPRE, Effurun'
where slug = 'art-fiesta-at-10';
