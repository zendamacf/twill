// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { TagField } from "./tag-field";

function setUp(saved: string[] = []) {
  const submit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
  const { container } = render(
    <form onSubmit={submit}>
      <TagField saved={saved} suggestions={[]} />
    </form>,
  );
  const form = container.querySelector("form") as HTMLFormElement;
  return { submit, field: screen.getByRole("combobox"), sent: () => new FormData(form).get("tags") };
}

const tags = () => screen.getAllByRole("button").map((button) => button.textContent);

test("adds a tag on Enter or a comma, without sending the form", async () => {
  const { field, submit } = setUp(["linen"]);

  await userEvent.type(field, "Work{Enter}summer,");

  expect(tags()).toEqual(["linen", "work", "summer"]);
  expect(submit).not.toHaveBeenCalled();
});

test("sends a tag that is still being typed", async () => {
  const { field, sent } = setUp(["linen"]);

  await userEvent.type(field, "work");

  expect(sent()).toBe("linen,work");
});

test("removes a tag with its button, or the last one with Backspace", async () => {
  const { field, sent } = setUp(["linen", "work", "summer"]);

  await userEvent.click(screen.getByRole("button", { name: "Remove linen" }));
  expect(document.activeElement).toBe(field);
  await userEvent.keyboard("{Backspace}");

  expect(sent()).toBe("work,");
});
