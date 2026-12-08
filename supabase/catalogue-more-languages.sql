-- Adds Indonesian, Thai, and the Brazilian Portuguese aliases to the live language functions.
-- Run this whole script once, as one transaction, only after it has been tested on a copy.
-- It replaces two functions. It does not rewrite catalogue rows, listings, prices, stock, or orders.
-- It does not treat "Chinese" or "zh" as English, Traditional Chinese, or Simplified Chinese.
-- Do not re-run catalogue-language.sql or market-search.sql.

begin;

create or replace function public.catalogue_language(value text)
returns text
language sql
immutable
as $$
  select case public.catalogue_fold(value)
    when '' then null
    when 'en' then 'English'
    when 'eng' then 'English'
    when 'english' then 'English'
    when 'ja' then 'Japanese'
    when 'jp' then 'Japanese'
    when 'jpn' then 'Japanese'
    when 'japanese' then 'Japanese'
    when 'ko' then 'Korean'
    when 'kor' then 'Korean'
    when 'korean' then 'Korean'
    when 'fr' then 'French'
    when 'fra' then 'French'
    when 'french' then 'French'
    when 'de' then 'German'
    when 'deu' then 'German'
    when 'ger' then 'German'
    when 'german' then 'German'
    when 'es' then 'Spanish'
    when 'spa' then 'Spanish'
    when 'spanish' then 'Spanish'
    when 'it' then 'Italian'
    when 'ita' then 'Italian'
    when 'italian' then 'Italian'
    when 'pt' then 'Portuguese'
    when 'por' then 'Portuguese'
    when 'portuguese' then 'Portuguese'
    when 'brazilian portuguese' then 'Portuguese'
    when 'portuguese (brazil)' then 'Portuguese'
    when 'portuguese (brazilian)' then 'Portuguese'
    when 'id' then 'Indonesian'
    when 'ind' then 'Indonesian'
    when 'indonesian' then 'Indonesian'
    when 'th' then 'Thai'
    when 'tha' then 'Thai'
    when 'thai' then 'Thai'
    when 'zh-cn' then 'Simplified Chinese'
    when 'zh-hans' then 'Simplified Chinese'
    when 'simplified chinese' then 'Simplified Chinese'
    when 'chinese simplified' then 'Simplified Chinese'
    when 'zh-tw' then 'Traditional Chinese'
    when 'zh-hk' then 'Traditional Chinese'
    when 'zh-hant' then 'Traditional Chinese'
    when 'traditional chinese' then 'Traditional Chinese'
    when 'chinese traditional' then 'Traditional Chinese'
    else null
  end;
$$;

create or replace function public.market_language(value text)
returns text
language sql
immutable
parallel safe
as $$
  select case replace(replace(lower(btrim(coalesce(value, ''))), chr(9), ' '), '  ', ' ')
    when 'en' then 'English' when 'eng' then 'English' when 'english' then 'English'
    when 'ja' then 'Japanese' when 'jp' then 'Japanese' when 'jpn' then 'Japanese' when 'japanese' then 'Japanese'
    when 'ko' then 'Korean' when 'kor' then 'Korean' when 'korean' then 'Korean'
    when 'fr' then 'French' when 'fra' then 'French' when 'french' then 'French'
    when 'de' then 'German' when 'deu' then 'German' when 'ger' then 'German' when 'german' then 'German'
    when 'es' then 'Spanish' when 'spa' then 'Spanish' when 'spanish' then 'Spanish'
    when 'it' then 'Italian' when 'ita' then 'Italian' when 'italian' then 'Italian'
    when 'pt' then 'Portuguese' when 'por' then 'Portuguese' when 'portuguese' then 'Portuguese'
    when 'brazilian portuguese' then 'Portuguese' when 'portuguese (brazil)' then 'Portuguese' when 'portuguese (brazilian)' then 'Portuguese'
    when 'id' then 'Indonesian' when 'ind' then 'Indonesian' when 'indonesian' then 'Indonesian'
    when 'th' then 'Thai' when 'tha' then 'Thai' when 'thai' then 'Thai'
    when 'zh-cn' then 'Simplified Chinese' when 'zh-hans' then 'Simplified Chinese'
    when 'simplified chinese' then 'Simplified Chinese' when 'chinese simplified' then 'Simplified Chinese'
    when 'zh-tw' then 'Traditional Chinese' when 'zh-hk' then 'Traditional Chinese' when 'zh-hant' then 'Traditional Chinese'
    when 'traditional chinese' then 'Traditional Chinese' when 'chinese traditional' then 'Traditional Chinese'
    else null
  end;
$$;

commit;
