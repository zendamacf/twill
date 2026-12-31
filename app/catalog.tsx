"use client";

import { type FormEvent, useRef, useState, useTransition } from "react";
import { CATEGORIES, FITS, type Item, matches } from "@/lib/items";
import { deleteItem, saveItem } from "./actions";
import { Logo } from "./logo";
import { type FormPhoto, PhotoField, savedPhoto } from "./photo-field";

type Editing = { item: Item | null; brand: string; category: string };

const VIEWS = { category: "Category", brand: "Brand" } as const;

type View = keyof typeof VIEWS;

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

export function Catalog({ items }: { items: Item[] }) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>("category");
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<Editing | null>(null);

  const owned = CATEGORIES.filter((name) => items.some((item) => item.category === name));
  // The chosen category goes away when its last item does.
  const category = owned.find((name) => name === filter) ?? "";
  const search = query.trim();
  const shown = category ? items.filter((item) => item.category === category) : items;
  const found = search ? shown.filter((item) => matches(item, search)) : shown;
  const add = (brand = "") => setEditing({ item: null, brand, category: category || CATEGORIES[0] });

  return (
    <>
      <header className="masthead denim">
        <div className="wrap top">
          <Logo />
          <button type="button" className="light" onClick={() => add()}>
            Add item
          </button>
        </div>
      </header>

      <div className="toolbar denim">
        <div className="wrap">
          <input
            type="search"
            aria-label="Search your clothes"
            placeholder="Search clothes"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {owned.length > 1 && (
            <fieldset>
              <legend className="hidden">Show category</legend>
              <div className="chips">
                {["", ...owned].map((name) => (
                  <button key={name} type="button" aria-pressed={category === name} onClick={() => setFilter(name)}>
                    {name || "All"}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      </div>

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
            <p>
              {search
                ? `Nothing ${category ? `in ${category} ` : ""}matches “${search}”.`
                : "Add the first piece of clothing you own."}
            </p>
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
  editing: { item, brand, category },
  brands,
  onClose,
}: {
  editing: Editing;
  brands: string[];
  onClose: () => void;
}) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const opened = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [photos, setPhotos] = useState<FormPhoto[]>(() => item?.photos.map(savedPhoto) ?? []);
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  // Fills in what the shop page says, without replacing anything already typed.
  function fill(details: { brand: string; name: string; colour: string }) {
    const values = { brand: details.brand, style: details.name, colour: details.colour };
    for (const [name, value] of Object.entries(values)) {
      const input = formRef.current?.elements.namedItem(name);
      if (input instanceof HTMLInputElement && !input.value.trim()) input.value = value;
    }
  }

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
          <select name="category" defaultValue={category}>
            {CATEGORIES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <div className="pair">
          <label>
            Colour <small>optional</small>
            <input name="colour" defaultValue={item?.colour} maxLength={40} autoComplete="off" />
          </label>
          <label>
            Size <small>optional</small>
            <input name="size" defaultValue={item?.size} maxLength={40} autoComplete="off" />
          </label>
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
