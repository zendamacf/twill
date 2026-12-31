"use client";

import { type FormEvent, useRef, useState, useTransition } from "react";
import {
  CATEGORIES,
  COLOURS,
  FITS,
  type Item,
  isSize,
  LENGTHS,
  sizesFor,
  splitSize,
  startingSize,
  takesLength,
  toColour,
} from "@/lib/items";
import { deleteItem, saveItem } from "../actions";
import { ColourField } from "./colour-field";
import { useReturnToCatalog } from "./history";
import { type FormPhoto, PhotoField, savedPhoto } from "./photo-field";

export function ItemForm({
  item,
  brand = "",
  category: startingCategory = CATEGORIES[0],
  brands,
  lastSizes = {},
  onAddAnother,
}: {
  item?: Item & { version: string };
  brand?: string;
  category?: string;
  brands: string[];
  lastSizes?: Record<string, string>;
  /** Given for a new item, to save it and start the next one. */
  onAddAnother?: (saved: { brand: string; category: string; size: string }) => void;
}) {
  const leave = useReturnToCatalog();
  const [error, setError] = useState("");
  const [category, setCategory] = useState<string>(item?.category ?? startingCategory);
  const [savedSize, savedLength] = splitSize(item?.size ?? "");
  const [[size, length], setSizing] = useState<[string, string]>(() =>
    item ? [savedSize, savedLength] : startingSize(startingCategory, lastSizes),
  );
  // A size the user chose outlasts a change of category, where the new one offers it.
  const sizeChosen = useRef(Boolean(item));
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [colour, setColour] = useState(item?.colour ?? "");
  const [photos, setPhotos] = useState<FormPhoto[]>(() => item?.photos.map(savedPhoto) ?? []);
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  // Fills in what the shop page says, without replacing anything already typed.
  function fill(details: { brand: string; name: string; colour: string }) {
    const values = { brand: details.brand, style: details.name };
    setColour((current) => current || toColour(details.colour));
    for (const [name, value] of Object.entries(values)) {
      const input = formRef.current?.elements.namedItem(name);
      if (input instanceof HTMLInputElement && value && !input.value.trim()) input.value = value;
    }
  }

  // Sizes differ between categories, so drop one that the new category doesn't offer.
  function changeCategory(next: string) {
    setCategory(next);
    if (sizeChosen.current && (size === savedSize || isSize(next, size))) return;
    sizeChosen.current = Boolean(item);
    setSizing(item ? ["", length] : startingSize(next, lastSizes));
  }

  // A value saved before these were lists stays selectable, so that editing doesn't lose it.
  const oldColour = item?.colour && !(COLOURS as readonly string[]).includes(item.colour) ? item.colour : "";
  const oldSize = savedSize && !isSize(category, savedSize) ? savedSize : "";

  // biome-ignore lint/suspicious/noConfusingVoidType: deleteItem resolves to void, which `undefined` does not accept.
  function run(action: () => Promise<{ error?: string } | void>, done = leave) {
    setError("");
    startTransition(async () => {
      try {
        const result = await action();
        if (result?.error) setError(result.error);
        else done();
      } catch {
        setError("That didn't save. Check your connection and try again.");
      }
    });
  }

  function save(element: HTMLFormElement, done?: (form: FormData) => void) {
    if (loadingPhotos) return;
    const form = new FormData(element);
    for (const photo of photos) form.append("photo", photo.file ?? photo.id);
    run(() => saveItem(item?.id ?? null, form), done && (() => done(form)));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save(event.currentTarget);
  }

  // Not a submit button, so that Enter still means Save.
  function addAnother() {
    const element = formRef.current;
    if (!element?.reportValidity()) return;
    save(element, (form) => onAddAnother?.({ brand: String(form.get("brand")).trim(), category, size: fullSize }));
  }

  const fullSize = length && takesLength(category, size) ? `${size} ${length}` : size;

  return (
    <form ref={formRef} onSubmit={submit} className="fields item-form">
      <h1>{item ? "Edit item" : "Add item"}</h1>
      {item && <input type="hidden" name="version" value={item.version} />}
      <div className="item-columns">
        <PhotoField
          photos={photos}
          setPhotos={setPhotos}
          busy={loadingPhotos}
          setBusy={setLoadingPhotos}
          onDetails={fill}
          size={fullSize}
        />
        <div>
          <section className="part">
            <h2>About it</h2>
            <label>
              Brand
              <input
                name="brand"
                defaultValue={item?.brand ?? brand}
                list="brands"
                maxLength={80}
                required
                autoComplete="off"
              />
            </label>
            <datalist id="brands">
              {brands.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            <label>
              Item name <small>optional</small>
              <input name="style" defaultValue={item?.style} maxLength={120} autoComplete="off" />
            </label>
            <label>
              Category
              <select name="category" value={category} onChange={(event) => changeCategory(event.target.value)}>
                {CATEGORIES.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <ColourField value={colour} onChange={setColour} saved={oldColour} />
          </section>
          <section className="part">
            <h2>Size and fit</h2>
            <div className="pair">
              <label>
                Size <small>optional</small>
                <select
                  name="size"
                  value={size}
                  onChange={(event) => {
                    sizeChosen.current = true;
                    setSizing([event.target.value, length]);
                  }}
                >
                  <option value="">Not set</option>
                  {oldSize && <option>{oldSize}</option>}
                  {sizesFor(category).map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.sizes.map((name) => (
                        <option key={name}>{name}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              {takesLength(category, size) && (
                <label>
                  Length <small>optional</small>
                  <select
                    name="length"
                    value={length}
                    onChange={(event) => {
                      sizeChosen.current = true;
                      setSizing([size, event.target.value]);
                    }}
                  >
                    <option value="">Not set</option>
                    {LENGTHS.map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <fieldset>
              <legend>
                Fit <small>optional</small>
              </legend>
              <div className="choices">
                {[["", "Not set"], ...Object.entries(FITS)].map(([value, name]) => (
                  <label key={value}>
                    <input type="radio" name="fit" value={value} defaultChecked={(item?.fit ?? "") === value} />
                    <span>{name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </section>
          <section className="part">
            <h2>Your notes</h2>
            <label>
              Bought on <small>optional</small>
              <input type="date" name="bought_on" defaultValue={item?.bought_on ?? ""} />
            </label>
            <label>
              Notes <small>optional</small>
              <textarea name="notes" defaultValue={item?.notes} rows={3} maxLength={1000} />
            </label>
          </section>
          {item && (
            <button
              type="button"
              className="link danger delete"
              disabled={pending}
              onClick={() => {
                if (confirm("Delete this item?")) run(() => deleteItem(item.id));
              }}
            >
              Delete item
            </button>
          )}
        </div>
      </div>
      <div className="buttons">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="secondary" onClick={leave}>
          Cancel
        </button>
        {onAddAnother && (
          <button type="button" className="secondary" disabled={pending || loadingPhotos} onClick={addAnother}>
            Save and add another
          </button>
        )}
        <button type="submit" className="primary" disabled={pending || loadingPhotos}>
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
