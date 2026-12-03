import { useId } from "react";

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export function Button({
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  return (
    <button
      className={cx(
        "inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50",
        variant === "primary" && "bg-primary text-primary-foreground hover:bg-primary/90",
        variant === "ghost" && "text-foreground hover:bg-muted",
        variant === "danger" && "text-danger hover:bg-danger-soft",
        className,
      )}
      {...props}
    />
  );
}

const fieldClass =
  "min-h-11 w-full rounded-xl border border-border-strong bg-card px-3 py-2 text-base focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:outline-none sm:text-sm";

export function Field({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input id={id} className={fieldClass} {...props} />
    </div>
  );
}

export function SelectField({
  label,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select id={id} className={fieldClass} {...props}>
        {children}
      </select>
    </div>
  );
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cx("animate-rise rounded-2xl border border-border bg-card p-5 shadow-sm shadow-black/[0.03] motion-reduce:animate-none", className)}
      {...props}
    />
  );
}

export function ErrorMessage({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : String(error);
  return (
    <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-soft-foreground">
      {message}
    </p>
  );
}

const TONES = {
  primary: "bg-primary-soft text-primary-soft-foreground",
  water: "bg-water-soft text-water-soft-foreground",
  money: "bg-money-soft text-money-soft-foreground",
  habit: "bg-habit-soft text-habit-soft-foreground",
} as const;

/** Card heading with a coloured icon badge and an optional action link on the right. */
export function CardHeader({
  title,
  icon,
  tone = "primary",
  id,
  action,
  className,
}: {
  className?: string;
  title: string;
  icon: React.ReactNode;
  tone?: keyof typeof TONES;
  id?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className={cx("mb-3 flex items-center justify-between gap-3", className)}>
      <h2 id={id} className="flex items-center gap-2.5 font-bold">
        <span aria-hidden className={cx("flex size-8 items-center justify-center rounded-xl [&_svg]:size-[18px]", TONES[tone])}>
          {icon}
        </span>
        {title}
      </h2>
      {action}
    </div>
  );
}
