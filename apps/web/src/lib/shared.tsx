import { Field, FieldLabel, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@twoux/ui";
import { type ReactNode, useEffect, useState } from "react";

export function useMedia(q: string) {
  const [on, setOn] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const f = () => setOn(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [q]);
  return on;
}

/** A part of the job panel, headed by a band. */
export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-inline">
      <div data-band className="flex h-6 items-center justify-between gap-inline">
        <h3 className="text-sm font-medium text-ink-2">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}
export const Bullets = ({ items }: { items: string[] }) => (
  <ul className="grid list-disc gap-tight pl-region text-base text-ink">
    {items.map((t) => (
      <li key={t}>{t}</li>
    ))}
  </ul>
);
export function Picker<V extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel,
  small,
  placeholder,
  render,
}: {
  label: string;
  /** Empty when nothing is chosen yet. */
  value: V | "";
  options: [V, string][];
  onChange: (v: V) => void;
  hideLabel?: boolean;
  small?: boolean;
  placeholder?: string;
  /** Draws an option, such as a status with its icon. */ render?: (value: V, text: string) => ReactNode;
}) {
  const id = `pick-${label.replace(/\W+/g, "-")}`;
  const select = (
    <Select value={value} onValueChange={(v) => onChange(v as V)}>
      <SelectTrigger id={id} size={small ? "sm" : "default"} aria-label={hideLabel ? label : undefined} className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map(([v, t]) => (
          <SelectItem key={v} value={v}>
            {render ? render(v, t) : t}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  return hideLabel ? (
    select
  ) : (
    <Field className="gap-inline">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {select}
    </Field>
  );
}
export const same = (a: string[]) => a.map((x) => [x, x] as [string, string]);
