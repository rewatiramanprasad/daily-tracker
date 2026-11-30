import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { profile } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { API, server } from "@/test/server";
import { PaymentForm } from "./payment-form";

function mockApi(saved = profile()) {
  const sent: unknown[] = [];
  server.use(
    http.get(`${API}/v1/me`, () => HttpResponse.json(saved)),
    http.patch(`${API}/v1/me`, async ({ request }) => {
      const body = (await request.json()) as Record<string, string | null>;
      sent.push(body);
      return HttpResponse.json(profile({ upi_id: body.upi_id, upi_mobile: body.upi_mobile }));
    }),
  );
  return sent;
}

describe("PaymentForm", () => {
  it("shows the saved UPI ID and mobile", async () => {
    mockApi(profile({ upi_id: "raman@okaxis", upi_mobile: "9876543210" }));
    renderWithProviders(<PaymentForm />);
    expect(await screen.findByLabelText(/upi id/i)).toHaveValue("raman@okaxis");
    expect(screen.getByLabelText(/mobile/i)).toHaveValue("9876543210");
  });

  it("saves only the payment details", async () => {
    const sent = mockApi();
    const { user } = renderWithProviders(<PaymentForm />);
    await user.type(await screen.findByLabelText(/upi id/i), "raman@okaxis");
    await user.type(screen.getByLabelText(/mobile/i), "98765 43210");
    await user.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
    expect(sent).toEqual([{ upi_id: "raman@okaxis", upi_mobile: "98765 43210" }]);
  });

  it("warns about a UPI ID without @ before sending", async () => {
    const sent = mockApi();
    const { user } = renderWithProviders(<PaymentForm />);
    await user.type(await screen.findByLabelText(/upi id/i), "raman");
    await user.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/like name@okaxis/i);
    expect(sent).toEqual([]);
  });

  it("explains why it asks", async () => {
    mockApi();
    renderWithProviders(<PaymentForm />);
    expect(await screen.findByText(/friends can pay you back in one tap/i)).toBeInTheDocument();
  });
});
