"use client";

import { useState } from "react";
import { Button, ErrorMessage, Field } from "@/components/ui";
import { Skeleton } from "@/components/states";
import type { Schemas } from "@/lib/api/client";
import { useProfile, useUpdateProfile } from "@/lib/queries";
import { isUpiId } from "@/lib/upi";

/** UPI ID and/or mobile, added to split statements so friends can pay back. */
export function PaymentForm() {
  const profile = useProfile();
  if (profile.isPending) return <Skeleton />;
  if (profile.isError) return <ErrorMessage error={profile.error} />;
  return <PaymentFields initial={profile.data} />;
}

function PaymentFields({ initial }: { initial: Schemas["ProfileOut"] }) {
  const update = useUpdateProfile();
  const [upiId, setUpiId] = useState(initial.upi_id ?? "");
  const [mobile, setMobile] = useState(initial.upi_mobile ?? "");
  const [problem, setProblem] = useState("");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const id = upiId.trim();
    if (id && !isUpiId(id)) {
      setProblem("Enter a UPI ID like name@okaxis. Find it in your UPI app under your profile.");
      return;
    }
    setProblem("");
    update.mutate({ upi_id: id || null, upi_mobile: mobile.trim() || null });
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-md flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Added to the WhatsApp message on Split &amp; share, so friends can pay you back in one tap.
      </p>
      <Field
        label="UPI ID"
        placeholder="name@okaxis"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={100}
        value={upiId}
        onChange={(e) => setUpiId(e.target.value)}
      />
      <Field
        label="Mobile for UPI (optional)"
        type="tel"
        inputMode="tel"
        placeholder="98765 43210"
        maxLength={16}
        value={mobile}
        onChange={(e) => setMobile(e.target.value)}
      />
      {problem && (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      )}
      <ErrorMessage error={update.error} />
      {update.isSuccess && (
        <p role="status" className="text-sm text-primary">
          Saved
        </p>
      )}
      <div>
        <Button type="submit" disabled={update.isPending}>
          Save
        </Button>
      </div>
    </form>
  );
}
