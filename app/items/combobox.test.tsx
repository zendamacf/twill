// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { Combobox } from "./combobox";

const submit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());

function Form() {
  const [value, setValue] = useState("M");
  return (
    <form onSubmit={submit}>
      <Combobox
        label="Size"
        name="size"
        value={value}
        onChange={setValue}
        groups={[
          { label: "Letter", options: ["S", "M"] },
          { label: "Number", options: ["8"] },
        ]}
        addLabel="Use"
        maxLength={30}
      />
    </form>
  );
}

const field = () => screen.getByRole<HTMLInputElement>("combobox");
const options = () => screen.queryAllByRole("option").map((option) => option.textContent);

beforeEach(() => {
  submit.mockClear();
  render(<Form />);
});

test("shows every option when opened, whatever the field already says", async () => {
  await userEvent.click(field());

  expect(options()).toEqual(["S", "M", "8"]);
});

test("picks with the keys, and only then lets Enter send the form", async () => {
  await userEvent.click(field());
  // Up from the field goes to the last option, and down from there to the first.
  await userEvent.keyboard("{ArrowUp}{ArrowDown}{Enter}");

  expect(field().value).toBe("S");
  expect(options()).toEqual([]);
  expect(submit).not.toHaveBeenCalled();

  await userEvent.keyboard("{Enter}");
  expect(submit).toHaveBeenCalledOnce();
});

test("offers what was typed when it is not in the list", async () => {
  await userEvent.clear(field());
  await userEvent.type(field(), "42R");

  expect(options()).toEqual(["Use “42R”"]);
  await userEvent.click(screen.getByRole("option"));
  expect(field().value).toBe("42R");
});

test("closes on Escape and keeps the value", async () => {
  await userEvent.click(field());
  await userEvent.keyboard("{ArrowDown}{Escape}");

  expect(options()).toEqual([]);
  expect(field().value).toBe("M");
});
