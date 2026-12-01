-- Geo-expansion ticket 07 (migration 0057): name_key (fold_text) is unchanged for every Latin name, so name order and
-- cursors do not move; Greek and Cyrillic letters are kept without their accents; slug_base transliterates them.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
select plan(6);

-- 0022's fold_text, as it was.
create function pg_temp.old_fold(name text) returns text language sql as $$
  select trim(regexp_replace(lower(extensions.unaccent('extensions.unaccent', name)), '[^a-z0-9]+', ' ', 'g'))
$$;

-- Existing Latin names, composed and decomposed, then every character of the Latin blocks, the combining marks and the
-- punctuation and signs a name may hold, each between two letters and on its own.
create temporary table tap_latin (name text);
insert into tap_latin
select n from unnest(array[
  'Demo Print House 01', 'Drukkerij Ème & Zonen', 'Imprimerie L''Écluse – Liège', 'Druckerei Müller & Söhne GmbH',
  'Œuvres d''Art Sérigraphie', 'Straßendruck ẞ', 'Drukarnia Łódź', 'Tiskárna Žďár nad Sázavou', 'Tipografia Brașov',
  'Tipografia Târgu Mureș', 'Tiskara Đurđevac', 'Nyomda Hódmezővásárhely', 'Stamperija Ħaż-Żebbuġ',
  'Trykkeriet Ærøskøbing', 'İstanbul Işık', 'Prentsmiðja Þór', 'Ljubljana Čuk', 'Imprenta Coruña',
  'Gráfica São João', 'Atelier № 5 ½ © ™', 'Print“Shop” «Zwölf»…', 'RISO·LAB', '  --  ', '']) as n;
insert into tap_latin select normalize(name, nfd) from tap_latin;
insert into tap_latin
select 'a' || chr(c) || 'b' from (
  select generate_series(32, 879) union all select generate_series(7680, 7935)
  union all select generate_series(8192, 8527)) as s(c)
where c not between 880 and 1327;
insert into tap_latin select substr(name, 2, 1) from tap_latin where name like 'a_b';

select cmp_ok((select count(*) from tap_latin), '>', 2000::bigint, 'the corpus holds names and every Latin character');
select is(
  (select string_agg(format('%s: %s <> %s', to_json(name), public.fold_text(name), pg_temp.old_fold(name)), '; ')
   from (select name from tap_latin where public.fold_text(name) is distinct from pg_temp.old_fold(name) limit 20) d),
  null, 'fold_text of a Latin name is what 0022''s was');

select is(
  array[public.fold_text('Τυπογραφείο Θεσσαλονίκης'), public.fold_text('ΤΥΠΟΓΡΑΦΕΊΟΣ ΰ ΐ Ἀθῆναι'),
        public.fold_text('Печатница Пловдив'), public.fold_text('Друкарня «Їжак» Ґ Ё Й'),
        public.fold_text(normalize('Τυπογραφείο Йод', nfd))],
  array['τυπογραφειο θεσσαλονικησ', 'τυπογραφειοσ υ ι αθηναι', 'печатница пловдив', 'друкарня іжак ґ е и',
        'τυπογραφειο иод'],
  'Greek and Cyrillic letters stay, without accents, and a final sigma is σ');

-- Every letter of the Greek and Cyrillic alphabets in use gives a slug letter, so no such name is "shop".
select is(
  (select string_agg(l, '') from unnest(string_to_array(
     'αβγδεζηθικλμνξοπρσςτυφχψωάέήίόύώϊϋΐΰабвгґдђѓеѐёєжзѕиѝіїйјклљмнњопрстћќуўфхцчџшщъыьэюяАΒΓΩЖЮЯЀЍ', null)) as l
   where public.slug_base(l) !~ '^[a-z]+$' or (l <> 'σ' and l <> 'ς' and public.slug_base(l) = 'shop')),
  null, 'every Greek and Cyrillic letter transliterates');

select is(
  array[public.slug_base('Τυπογραφείο Θεσσαλονίκης'), public.slug_base('Печатница Пловдив'),
        public.slug_base('Drukarnia Łódź'), public.slug_base('Tipografia Brașov'), public.slug_base('印刷'),
        public.slug_base(repeat('щ', 40)), public.slug_base('сѐ ѝ')],
  array['typografeio-thessalonikis', 'pechatnitsa-plovdiv', 'drukarnia-lodz', 'tipografia-brasov', 'shop',
        repeat('sht', 20), 'se-i'],
  'slug_base: readable ASCII, at most 60 characters, "shop" only when nothing spells');

select ok(
  not has_function_privilege('atlas_public', 'public.slug_base(text)', 'execute')
  and not has_function_privilege('atlas_app', 'public.slug_base(text)', 'execute')
  and has_function_privilege('nomination_reviewer', 'public.slug_base(text)', 'execute')
  and has_function_privilege('listing_curator', 'public.slug_base(text)', 'execute')
  and has_function_privilege('catalogue_importer', 'public.slug_base(text)', 'execute'),
  'slug_base runs for the three functions that make slugs, not for the app or the public');

select * from finish();
rollback;
