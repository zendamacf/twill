-- Write typed waist and length sizes, such as "32/34" or "w32 x l34", the way the lists do: "W32 L34".
UPDATE "items"
SET "size" = regexp_replace(trim("size"), '^W?\s*(\d\d)\s*[/x ]\s*L?\s*(\d\d)$', 'W\1 L\2', 'i')
WHERE "category" = 'Trousers and jeans'
  -- Only waists 24 to 44 with lengths 26 to 38, which are the ones offered.
  AND trim("size") ~* '^W?\s*(2[4-9]|3\d|4[0-4])\s*[/x ]\s*L?\s*(2[6-9]|3[0-8])$';
