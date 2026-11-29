import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button, Field, SelectField } from "./ui";

describe("form controls on phones", () => {
  // iOS Safari zooms the whole page when a focused input's text is under 16px.
  it("inputs and selects use 16px text on phones, smaller from sm up", () => {
    render(
      <>
        <Field label="Amount" />
        <SelectField label="Meal">
          <option>Lunch</option>
        </SelectField>
      </>,
    );
    for (const el of [screen.getByLabelText("Amount"), screen.getByLabelText("Meal")]) {
      expect(el).toHaveClass("text-base", "sm:text-sm");
    }
  });

  it("controls are at least 44px tall to be easy to tap", () => {
    render(
      <>
        <Field label="Amount" />
        <Button>Save</Button>
      </>,
    );
    expect(screen.getByLabelText("Amount")).toHaveClass("min-h-11");
    expect(screen.getByRole("button", { name: "Save" })).toHaveClass("min-h-11");
  });
});
