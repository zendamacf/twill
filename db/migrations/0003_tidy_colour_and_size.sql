-- Colour and size are now chosen from lists. Match older typed values to them where only
-- the case, spacing or spelling differs. Anything else is left as it was typed.
UPDATE "items" SET "colour" = "listed"."name"
FROM unnest(ARRAY[
  'Black', 'White', 'Cream', 'Beige', 'Tan', 'Brown', 'Grey', 'Navy', 'Blue', 'Green',
  'Olive', 'Yellow', 'Orange', 'Red', 'Burgundy', 'Pink', 'Purple', 'Silver', 'Gold', 'Multicolour'
]) AS "listed"("name")
WHERE lower(trim("items"."colour")) = lower("listed"."name") AND "items"."colour" <> "listed"."name";--> statement-breakpoint
UPDATE "items" SET "colour" = 'Grey' WHERE lower(trim("colour")) = 'gray';--> statement-breakpoint
UPDATE "items" SET "size" = upper(trim("size"))
WHERE "category" <> 'Shoes'
  AND upper(trim("size")) IN ('XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL')
  AND "size" <> upper(trim("size"));
