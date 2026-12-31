"use client";

import { Search } from "lucide-react";
import { type FormEvent, useRef, useState, useTransition } from "react";
import {
  CATEGORIES,
  COLOURS,
  FITS,
  type Item,
  isSize,
  LENGTHS,
  matches,
  sizesFor,
  splitSize,
  takesLength,
  toColour,
} from "@/lib/items";
import { AccountMenu } from "./account-menu";
import { deleteItem, saveItem } from "./actions";
import { Logo } from "./logo";
import { type FormPhoto, PhotoField, savedPhoto } from "./photo-field";

type Editing = { item: Item | null; brand: string; category: string };

const VIEWS = { category: "Category", brand: "Brand" } as const;

type View = keyof typeof VIEWS;

// Defined outside the component, so that it runs only when the field first appears.
const focus = (input: HTMLInputElement | null) => input?.focus();

// Items arrive sorted by brand, so each category section is in brand order too.
function sections(items: Item[], view: View) {
  if (view === "brand") {
    const groups = Map.groupBy(items, (item) => item.brand.toLowerCase());
    return [...groups].map(([key, group]) => ({ key, title: group[0].brand, items: group }));
  }
  const groups = Map.groupBy(items, (item) => item.category);
  return CATEGORIES.flatMap((name) => {
    const group = groups.get(name);
    return group ? [{ key: name, title: name, items: group }] : [];
  });
}

export function Catalog({ items, email }: { items: Item[]; email: string }) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<View>("category");
  const [editing, setEditing] = useState<Editing | null>(null);

  const search = query.trim();
  const found = search ? items.filter((item) => matches(item, search)) : items;
  const add = (brand = "") => setEditing({ item: null, brand, category: CATEGORIES[0] });

  // Closing clears the search, so that nothing stays filtered out of sight.
  function closeSearch() {
    setSearching(false);
    setQuery("");
  }

  return (
    <>
      <header className="masthead denim">
        <div className="wrap top">
          <Logo />
          {searching && (
            <input
              ref={focus}
              type="search"
              aria-label="Search your clothes"
              placeholder="Search clothes"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  closeSearch();
                  searchButton.current?.focus();
                }
              }}
            />
          )}
          <div className="actions">
            <button
              ref={searchButton}
              type="button"
              className="icon-button"
              aria-label="Search"
              aria-expanded={searching}
              onClick={() => (searching ? closeSearch() : setSearching(true))}
            >
              <Search aria-hidden="true" />
            </button>
            <button type="button" className="light" onClick={() => add()}>
              Add item
            </button>
            <AccountMenu email={email} canExport={items.length > 0} />
          </div>
        </div>
      </header>

      <div className="wrap">
        <h1 className="hidden">My clothes</h1>

        {items.length > 0 && (
          <div className="summary">
            <p role="status">
              {found.length < items.length ? `${found.length} of ${items.length}` : items.length}{" "}
              {items.length === 1 ? "item" : "items"}
            </p>
            <fieldset>
              <legend className="hidden">Group by</legend>
              <div className="choices">
                {Object.entries(VIEWS).map(([value, name]) => (
                  <label key={value}>
                    <input type="radio" name="view" checked={view === value} onChange={() => setView(value as View)} />
                    <span>{name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        )}

        {found.length === 0 && (
          <div className="empty">
            <p>{search ? `Nothing matches “${search}”.` : "Add the first piece of clothing you own."}</p>
            {search && (
              <button type="button" className="link" onClick={() => add(search)}>
                Add “{search}”
              </button>
            )}
          </div>
        )}

        {sections(found, view).map((section) => (
          <section key={`${view}:${section.key}`} className="group">
            <h2>{section.title}</h2>
            <ul>
              {section.items.map((item) => (
                <li key={item.id}>
                  <ItemCard
                    item={item}
                    view={view}
                    onOpen={() => setEditing({ item, brand: item.brand, category: item.category })}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {editing && (
        <ItemDialog
          editing={editing}
          brands={[...new Set(items.map((item) => item.brand))]}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function ItemCard({ item, view, onOpen }: { item: Item; view: View; onOpen: () => void }) {
  const title = view === "category" ? item.brand : item.style || item.category;
  const subtitle = view === "category" ? item.style : item.style && item.category;

  return (
    <button type="button" className="card" onClick={onOpen}>
      <span className="shot">
        {item.photos[0] ? (
          // biome-ignore lint/performance/noImgElement: the image optimizer can't send the session cookie.
          <img src={`/photos/${item.photos[0]}?size=thumb`} alt="" loading="lazy" />
        ) : (
          <span className="blank" aria-hidden="true">
            No photo
          </span>
        )}
        {item.size && (
          <span className="label">
            <span className="hidden">Size </span>
            {item.size}
          </span>
        )}
      </span>
      <span className="style">{title}</span>
      {subtitle && <span className="sub">{subtitle}</span>}
    </button>
  );
}

function ItemDialog({
  editing: { item, brand, category: initialCategory },
  brands,
  onClose,
}: {
  editing: Editing;
  brands: string[];
  onClose: () => void;
}) {
  const [error, setError] = useState("");
  const [category, setCategory] = useState(initialCategory);
  const [savedSize, savedLength] = splitSize(item?.size ?? "");
  const [size, setSize] = useState(savedSize);
  const [length, setLength] = useState(savedLength);
  const [pending, startTransition] = useTransition();
  const opened = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [photos, setPhotos] = useState<FormPhoto[]>(() => item?.photos.map(savedPhoto) ?? []);
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  // Fills in what the shop page says, without replacing anything already typed.
  function fill(details: { brand: string; name: string; colour: string }) {
    const values = { brand: details.brand, style: details.name, colour: toColour(details.colour) };
    for (const [name, value] of Object.entries(values)) {
      const input = formRef.current?.elements.namedItem(name);
      const fillable = input instanceof HTMLInputElement || input instanceof HTMLSelectElement;
      if (fillable && value && !input.value.trim()) input.value = value;
    }
  }

  // Sizes differ between categories, so drop one that the new category doesn't offer.
  function changeCategory(next: string) {
    setCategory(next);
    if (size !== savedSize && !isSize(next, size)) setSize("");
  }

  // A value saved before these were lists stays selectable, so that editing doesn't lose it.
  const oldColour = item?.colour && !(COLOURS as readonly string[]).includes(item.colour) ? item.colour : "";
  const oldSize = savedSize && !isSize(category, savedSize) ? savedSize : "";

  function open(dialog: HTMLDialogElement | null) {
    if (dialog && !opened.current) {
      opened.current = true;
      dialog.showModal();
    }
  }

  // biome-ignore lint/suspicious/noConfusingVoidType: deleteItem resolves to void, which `undefined` does not accept.
  function run(action: () => Promise<{ error?: string } | void>) {
    setError("");
    startTransition(async () => {
      try {
        const result = await action();
        if (result?.error) setError(result.error);
        else onClose();
      } catch {
        setError("That didn't save. Check your connection and try again.");
      }
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loadingPhotos) return;
    const form = new FormData(event.currentTarget);
    for (const photo of photos) form.append("photo", photo.file ?? photo.id);
    run(() => saveItem(item?.id ?? null, form));
  }

  return (
    <dialog ref={open} onClose={onClose} aria-labelledby="dialog-title">
      <form ref={formRef} onSubmit={submit} className="fields">
        <h2 id="dialog-title">{item ? "Edit item" : "Add item"}</h2>
        <PhotoField
          photos={photos}
          setPhotos={setPhotos}
          busy={loadingPhotos}
          setBusy={setLoadingPhotos}
          onDetails={fill}
        />
        <label>
          Brand
          <input name="brand" defaultValue={brand} list="brands" maxLength={80} required autoComplete="off" />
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
        <div className="pair">
          <label>
            Colour <small>optional</small>
            <select name="colour" defaultValue={item?.colour ?? ""}>
              <option value="">Not set</option>
              {oldColour && <option>{oldColour}</option>}
              {COLOURS.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Size <small>optional</small>
            <select name="size" value={size} onChange={(event) => setSize(event.target.value)}>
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
              <select name="length" value={length} onChange={(event) => setLength(event.target.value)}>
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
        <label>
          Notes <small>optional</small>
          <textarea name="notes" defaultValue={item?.notes} rows={3} maxLength={1000} />
        </label>
        <label>
          Bought on <small>optional</small>
          <input type="date" name="bought_on" defaultValue={item?.bought_on ?? ""} />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="buttons">
          {item && (
            <button
              type="button"
              className="link danger"
              disabled={pending}
              onClick={() => {
                if (confirm("Delete this item?")) run(() => deleteItem(item.id));
              }}
            >
              Delete
            </button>
          )}
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={pending || loadingPhotos}>
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
