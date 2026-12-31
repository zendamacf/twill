"use client";

import { type FormEvent, useRef, useState, useTransition } from "react";
import { CATEGORIES, FITS, type Item, matches } from "@/lib/items";
import { deleteItem, saveItem } from "./actions";

type Editing = { item: Item | null; brand: string };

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
  const [editing, setEditing] = useState<Editing | null>(null);

  const search = query.trim();
  const found = search ? items.filter((item) => matches(item, search)) : items;
  const add = (brand = "") => setEditing({ item: null, brand });

  return (
    <>
      <div className="bar">
        <input
          type="search"
          aria-label="Search your clothes"
          placeholder="Search clothes"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="button" className="primary" onClick={() => add()}>
          Add item
        </button>
      </div>

      {items.length > 0 && (
        <div className="summary">
          <p role="status">
            {search ? `${found.length} of ${items.length}` : items.length} {items.length === 1 ? "item" : "items"}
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
                <button type="button" className="item" onClick={() => setEditing({ item, brand: item.brand })}>
                  <span className="detail">
                    <span className="style">
                      {view === "category" ? `${item.brand} ${item.style}`.trim() : item.style || item.category}
                    </span>
                    <span className="meta">
                      {item.colour && <span>{item.colour}</span>}
                      {item.fit && <span className={`fit ${item.fit}`}>{FITS[item.fit]}</span>}
                      {view === "brand" && item.style && <span>{item.category}</span>}
                      {item.bought_on && <span>Bought {item.bought_on.slice(0, 4)}</span>}
                    </span>
                    {item.notes && <span className="notes">{item.notes}</span>}
                  </span>
                  {item.size && <span className="label">{item.size}</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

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

function ItemDialog({
  editing: { item, brand },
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
    const form = new FormData(event.currentTarget);
    run(() => saveItem(item?.id ?? null, form));
  }

  return (
    <dialog ref={open} onClose={onClose} aria-labelledby="dialog-title">
      <form onSubmit={submit} className="fields">
        <h2 id="dialog-title">{item ? "Edit item" : "Add item"}</h2>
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
          <select name="category" defaultValue={item?.category ?? CATEGORIES[0]}>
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
          <button type="submit" className="primary" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
