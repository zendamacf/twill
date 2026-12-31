"use client";

import { ChevronDown } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { brandChoices, LIMITS } from "@/lib/items";

/** A combobox: pick a brand the user already has, or type a new one. */
export function BrandField({
  value,
  onChange,
  brands,
}: {
  value: string;
  onChange: (value: string) => void;
  brands: string[];
}) {
  const id = useId();
  const listId = `${id}-list`;
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  // Opening shows every brand. Only typing narrows the list.
  const [typed, setTyped] = useState("");
  // The option the arrow keys are on, or -1 while none is.
  const [active, setActive] = useState(-1);

  const { matching, added } = brandChoices(brands, typed);
  const options = added ? [...matching, added] : matching;
  const shown = open && options.length > 0;
  const optionId = (index: number) => `${id}-option-${index}`;

  useEffect(() => {
    if (shown && active >= 0) document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [shown, active, id]);

  function show() {
    if (open) return;
    setTyped("");
    setActive(-1);
    setOpen(true);
  }

  function choose(brand: string) {
    onChange(brand);
    setOpen(false);
  }

  function keyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!shown) return show();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => {
        if (current < 0) return step === 1 ? 0 : options.length - 1;
        return (current + step + options.length) % options.length;
      });
    } else if (event.key === "Enter" && shown && active >= 0) {
      // Enter would otherwise save the item.
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === "Escape" && shown) {
      event.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className="combobox">
      <label htmlFor={id}>Brand</label>
      <div className="combobox-input">
        <input
          ref={input}
          id={id}
          name="brand"
          role="combobox"
          aria-expanded={shown}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={shown && active >= 0 ? optionId(active) : undefined}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            setTyped(event.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onClick={show}
          onKeyDown={keyDown}
          onBlur={() => setOpen(false)}
          maxLength={LIMITS.brand}
          required
          autoComplete="off"
        />
        {brands.length > 0 && (
          <button
            type="button"
            tabIndex={-1}
            className="combobox-toggle"
            aria-label="Show brands"
            aria-controls={listId}
            aria-expanded={shown}
            // Keeps the focus in the field.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              input.current?.focus();
              if (shown) setOpen(false);
              else show();
            }}
          >
            <ChevronDown aria-hidden="true" />
          </button>
        )}
        <div id={listId} role="listbox" aria-label="Brands" className="options" hidden={!shown}>
          {options.map((brand, index) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are handled by the input, which keeps the focus.
            <div
              key={brand}
              id={optionId(index)}
              role="option"
              tabIndex={-1}
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(brand)}
            >
              {brand === added ? `Add “${brand}”` : brand}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
