-- Geo-expansion ticket 02 benchmark (D-084 §5): 250,000 generated places, labelled synthetic, for a scratch database
-- on the local Docker stack only (bench.test.ts creates it; never the shared database, never a hosted one). Not real
-- data: the countries are the user-assigned ISO codes XA–XZ and QM–QZ (40, created `closed` like every new row), the
-- names are made of syllables, and the source says so. Deterministic: every choice comes from md5 of the row number.
--
-- Shape, chosen to load the lookup the way the Europe and the Americas gazetteer will:
-- * 1 in 5 names comes from a pool of 3,000 shared names (each in about 17 places across countries: "Paris", "San José");
--   the rest are three or four syllables, so they rarely repeat (a real gazetteer repeats far fewer names).
-- * Accents in Latin names (é ü ø ł ñ ç), and 1 in 40 names in Greek and 1 in 40 in Cyrillic letters.
-- * An official name in name_de (60 % the English name, 40 % a local form), 30 % one alias and 10 % two.
-- * One to three four-digit postal codes per place: about 50 places per code across the 40 countries.
-- * 25 region names repeated in every country.

insert into public.countries (code, name_en, postal_check, postal_pattern, calling_code, address_format)
select c, 'Synthetic country ' || c, 'review', '^[0-9]{4}$', '999', '{place}, {postal} · {country}'
from unnest(array['XA','XB','XC','XD','XE','XF','XG','XH','XI','XJ','XK','XL','XM','XN','XO','XP','XQ','XR','XS',
                  'XT','XU','XV','XW','XX','XY','XZ','QM','QN','QO','QP','QQ','QR','QS','QT','QU','QV','QW','QX',
                  'QY','QZ']) as c;

insert into public.sources (id, source_type, name, license, attribution, version)
values ('b0000000-0000-4000-8000-0000000000be', 'other', 'Synthetic benchmark gazetteer (labelled, generated)',
        'Generated test data; these are not places', 'Print Shop Atlas benchmark (geo-expansion ticket 02)',
        'geo-02-bench-1');

with latin as (
  select array['ba','be','bri','ca','cor','da','del','do','fa','fer','ga','gen','ha','hal','ka','kir','la','lin','lo',
               'ma','mar','mon','na','nor','o','pa','per','ra','ri','ro','sa','san','se','ta','ter','to','u','va','ven',
               'vi','wa','we','za','zé','lü','mø','ña','çi','ło','ber','gand','ant','brux','lie','rot','ams','lux',
               'por','par','mad','lis','vie']::text[] as s
), greek as (
  select array['θε','σα','λο','νί','κη','πά','τρα','ρό','δο','κέ','ρκυ','ρα','λά','ρι','σα','μος']::text[] as s
), cyrillic as (
  select array['пло','вдив','мо','сква','ка','зань','но','во','си','бирск','тю','мень','йош','кар','ола','ри']::text[]
    as s
), n as (
  select i, ('x' || substr(h, 1, 7))::bit(28)::int as a, ('x' || substr(h, 8, 7))::bit(28)::int as b,
         ('x' || substr(h, 15, 7))::bit(28)::int as c, ('x' || substr(h, 22, 7))::bit(28)::int as d,
         ('x' || substr(h, 29, 4))::bit(16)::int as e
  from generate_series(1, 250000) as i cross join lateral (select md5(i::text) as h) m
), named as (
  select n.*,
         initcap(case
           when d % 40 = 1 then g.s[a % 16 + 1] || g.s[b % 16 + 1] || g.s[c % 16 + 1]
           when d % 40 = 2 then y.s[a % 16 + 1] || y.s[b % 16 + 1]
           -- the shared pool: the same 3,000 names in many countries
           when d % 5 = 0 then l.s[(d / 5) % 3000 % 62 + 1] || l.s[(d / 5) % 3000 / 62 % 62 + 1]
           else l.s[a % 62 + 1] || l.s[b % 62 + 1] || l.s[c % 62 + 1]
                || case when e % 2 = 0 then l.s[(c / 62) % 62 + 1] else '' end
         end) as name,
         initcap(l.s[(a / 7) % 62 + 1] || l.s[(b / 7) % 62 + 1] || 'ia') as alias1,
         initcap(l.s[(c / 7) % 62 + 1] || 'stad') as alias2
  from n cross join latin l cross join greek g cross join cyrillic y
)
insert into public.places (slug, country, region, municipality, name_en, name_de, aliases, postal_codes,
                           reference_point, land_area_km2, source_id)
select coalesce(nullif(trim(both '-' from regexp_replace(lower(extensions.unaccent(name)), '[^a-z0-9]+', '-', 'g')),
                       ''), 'place') || '-' || i,
       (array['XA','XB','XC','XD','XE','XF','XG','XH','XI','XJ','XK','XL','XM','XN','XO','XP','XQ','XR','XS','XT',
              'XU','XV','XW','XX','XY','XZ','QM','QN','QO','QP','QQ','QR','QS','QT','QU','QV','QW','QX','QY',
              'QZ'])[i % 40 + 1],
       'Region ' || (c % 25),
       name,
       name,
       case when e % 5 < 3 then name else name || case when e % 2 = 0 then 'e' else 'en' end end,
       case when e % 10 < 3 then array[alias1] when e % 10 = 3 then array[alias1, alias2] else '{}' end,
       (array[lpad((a % 10000)::text, 4, '0'), lpad((b % 10000)::text, 4, '0'),
              lpad((c % 10000)::text, 4, '0')])[1:1 + e % 3],
       extensions.st_setsrid(extensions.st_makepoint(-120 + (a % 160000) / 1000.0, -50 + (b % 120000) / 1000.0),
                             4326)::extensions.geography,
       1 + c % 2000,
       'b0000000-0000-4000-8000-0000000000be'
from named;

analyze public.places;
analyze public.place_names;
