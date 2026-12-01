-- Geo-expansion ticket 07, review: `slug_base` (0057) also spells ѐ (U+0450) and ѝ (U+045D), the grave-accented
-- letters of Macedonian and Bulgarian that unaccent leaves. Before, they were dropped from a new slug, and a name of
-- nothing else was `shop`. Existing slugs are never rewritten. `create or replace` keeps the owner and grants.
-- Rollback, in a new migration: recreate 0057's slug_base.

create or replace function public.slug_base(name text) returns text
language sql stable parallel safe set search_path = '' as $$
  select coalesce(nullif(trim(both '-' from left(trim(both '-' from regexp_replace(
    (select string_agg(coalesce(
        '{"α":"a","β":"v","γ":"g","δ":"d","ε":"e","ζ":"z","η":"i","θ":"th","ι":"i","κ":"k","λ":"l","μ":"m","ν":"n",
          "ξ":"x","ο":"o","π":"p","ρ":"r","σ":"s","ς":"s","τ":"t","υ":"y","φ":"f","χ":"ch","ψ":"ps","ω":"o",
          "а":"a","б":"b","в":"v","г":"g","ґ":"g","д":"d","ђ":"dj","ѓ":"gj","е":"e","ѐ":"e","є":"ye","ж":"zh","з":"z",
          "ѕ":"dz","и":"i","ѝ":"i","і":"i","ї":"yi","й":"y","ј":"j","к":"k","л":"l","љ":"lj","м":"m","н":"n","њ":"nj",
          "о":"o","п":"p","р":"r","с":"s","т":"t","ћ":"c","ќ":"kj","у":"u","ў":"u","ф":"f","х":"h","ц":"ts",
          "ч":"ch","џ":"dz","ш":"sh","щ":"sht","ъ":"a","ы":"y","ь":"y","э":"e","ю":"yu","я":"ya"}'::jsonb ->> l.ch,
        l.ch), '' order by l.n)
     from unnest(string_to_array(
       replace(replace(replace(
         lower(extensions.unaccent('extensions.unaccent', normalize(name, nfc)) collate pg_catalog.pg_unicode_fast),
         'ου', 'ou'), 'αυ', 'au'), 'ευ', 'eu'), null)) with ordinality as l(ch, n)),
    '[^a-z0-9]+', '-', 'g')), 60)), ''), 'shop')
$$;
