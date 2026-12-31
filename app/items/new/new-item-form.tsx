"use client";

import { useState } from "react";
import { ItemForm } from "../item-form";

/** A form that starts again after each item, keeping the brand and category for the next. */
export function NewItemForm({
  brand,
  brands,
  tags,
  lastSizes,
}: {
  brand: string;
  brands: string[];
  tags: string[];
  lastSizes: Record<string, string>;
}) {
  const [next, setNext] = useState<{ count: number; brand: string; category?: string }>({ count: 0, brand });
  // Kept here too, because the next form starts before the server's newer sizes arrive.
  const [savedSizes, setSavedSizes] = useState<Record<string, string>>({});

  return (
    <>
      <p role="status" className="added">
        {next.count > 0 && `Saved. ${next.count} added so far.`}
      </p>
      <ItemForm
        // A new key empties every field and photo.
        key={next.count}
        brand={next.brand}
        category={next.category}
        brands={brands}
        tags={tags}
        lastSizes={{ ...lastSizes, ...savedSizes }}
        onAddAnother={({ size, ...saved }) => {
          setNext({ count: next.count + 1, ...saved });
          if (size) setSavedSizes({ ...savedSizes, [saved.category]: size });
          window.scrollTo(0, 0);
        }}
      />
    </>
  );
}
