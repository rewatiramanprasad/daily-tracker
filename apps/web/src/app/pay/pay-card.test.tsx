import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { navigation } from "@/test/router";
import { PayCard } from "./pay-card";

describe("Pay page (public, opened from WhatsApp)", () => {
  it("shows who to pay and how much, with a button that opens a UPI app", () => {
    navigation.search = "pa=raman%40okaxis&pn=Raman&am=190.00&tn=November%202026";
    render(<PayCard />);
    expect(screen.getByRole("heading", { name: /pay ₹190.00/i })).toBeInTheDocument();
    expect(screen.getByText("to Raman")).toBeInTheDocument();
    expect(screen.getByText("raman@okaxis")).toBeInTheDocument();
    expect(screen.getByText("November 2026")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open upi app/i })).toHaveAttribute(
      "href",
      "upi://pay?pa=raman%40okaxis&pn=Raman&am=190.00&cu=INR&tn=November%202026",
    );
  });

  it("copies the UPI ID for paying from a laptop", async () => {
    navigation.search = "pa=raman%40okaxis&am=50";
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    render(<PayCard />);
    await user.click(screen.getByRole("button", { name: /copy upi id/i }));
    expect(writeText).toHaveBeenCalledWith("raman@okaxis");
    expect(await screen.findByText(/copied/i)).toBeInTheDocument();
  });

  it("explains a broken or edited link instead of offering to pay", () => {
    navigation.search = "pa=raman&am=190";
    render(<PayCard />);
    expect(screen.getByText(/this payment link isn't complete/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /open upi app/i })).not.toBeInTheDocument();
  });
});
