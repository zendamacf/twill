"use client";

import { ChevronDown } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { comboboxChoices, type OptionGroup } from "@/lib/items";

/** A text field with a list of options: pick one of them, or type anything else. */
export function Combobox({
  label,
  name,
  value,
  onChange,
  groups,
  addLabel,
  maxLength,
  required = false,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  groups: OptionGroup[];
  /** What the list says before a typed value that is not an option, such as "Add". */
  addLabel: string;
  maxLength: number;
  required?: boolean;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  // Opening shows every option. Only typing narrows the list.
  const [typed, setTyped] = useState("");
  // The option the arrow keys are on, or -1 while none is.
  const [active, setActive] = useState(-1);

  const { matching, added } = comboboxChoices(groups, typed);
  const sections = added ? [...matching, { label: "", options: [added] }] : matching;
  const options = sections.flatMap((section) => section.options);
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

  function choose(option: string) {
    onChange(option);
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
      <label htmlFor={id}>
        {label} {!required && <small>optional</small>}
      </label>
      <div className="combobox-input">
        <input
          ref={input}
          id={id}
          name={name}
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
          maxLength={maxLength}
          required={required}
          autoComplete="off"
        />
        {groups.some((group) => group.options.length > 0) && (
          <button
            type="button"
            tabIndex={-1}
            className="combobox-toggle"
            aria-label={`Show options for ${label.toLowerCase()}`}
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
        <div id={listId} role="listbox" aria-label={label} className="options" hidden={!shown}>
          {sections.map((section) => {
            const heading = section.label && `${id}-${section.label}`;
            return (
              // biome-ignore lint/a11y/useSemanticElements: a listbox groups its options with this role.
              <div key={section.label} role="group" aria-labelledby={heading || undefined}>
                {heading && (
                  <small id={heading} role="presentation">
                    {section.label}
                  </small>
                )}
                {section.options.map((option) => {
                  const index = options.indexOf(option);
                  return (
                    // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are handled by the input, which keeps the focus.
                    <div
                      key={option}
                      id={optionId(index)}
                      role="option"
                      tabIndex={-1}
                      aria-selected={index === active}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(option)}
                    >
                      {option === added ? `${addLabel} “${option}”` : option}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
