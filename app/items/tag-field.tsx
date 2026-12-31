"use client";

import { X } from "lucide-react";
import { type KeyboardEvent, useId, useRef, useState } from "react";
import { MAX_TAGS, toTags } from "@/lib/items";

/** Type a tag, then Enter or a comma. A tag that is still in the field when the form is sent counts too. */
export function TagField({ saved, suggestions }: { saved: string[]; suggestions: string[] }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [tags, setTags] = useState(saved);
  const [text, setText] = useState("");

  function add(typed: string) {
    setTags(toTags([...tags, typed].join()));
    setText("");
  }

  function keyDown(event: KeyboardEvent) {
    if (event.key === "Enter" && text.trim()) {
      // Enter would otherwise save the item.
      event.preventDefault();
      add(text);
    } else if (event.key === "Backspace" && !text) {
      setTags(tags.slice(0, -1));
    }
  }

  function remove(tag: string) {
    setTags(tags.filter((other) => other !== tag));
    // The button that had the focus is gone.
    input.current?.focus();
  }

  return (
    <div>
      <label htmlFor={id}>
        Tags <small>optional, up to {MAX_TAGS}</small>
      </label>
      <input
        ref={input}
        id={id}
        className="tag-input"
        value={text}
        onChange={(event) => (event.target.value.includes(",") ? add(event.target.value) : setText(event.target.value))}
        onKeyDown={keyDown}
        onBlur={() => text.trim() && add(text)}
        list={`${id}-list`}
        placeholder="Such as summer, work"
        autoComplete="off"
        enterKeyHint="done"
      />
      <datalist id={`${id}-list`}>
        {suggestions
          .filter((tag) => !tags.includes(tag))
          .map((tag) => (
            <option key={tag} value={tag} />
          ))}
      </datalist>
      <input type="hidden" name="tags" value={[...tags, text].join()} />
      <ul className="tags" aria-label="Tags">
        {tags.map((tag) => (
          <li key={tag}>
            <button type="button" className="tag" aria-label={`Remove ${tag}`} onClick={() => remove(tag)}>
              {tag}
              <X aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
