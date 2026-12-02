"use client";

import { useState } from "react";
import type { CategoryOption } from "@/lib/expenses/categories";
import { FieldLabel, SELECT_CLASS } from "./field";

/**
 * Two-step category choice: top-level category, then its subcategory
 * («без подкатегории» = the category itself). Controlled via value/onChange,
 * or uncontrolled with defaultValue; `name` posts the chosen id in a form.
 */
export function CategoryPicker({
  categories,
  value,
  defaultValue = "",
  onChange,
  name,
  disabled,
  label = "Категория",
  emptyLabel = "— без категории —",
  inline = false,
}: {
  categories: CategoryOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  name?: string;
  disabled?: boolean;
  label?: string | null;
  emptyLabel?: string;
  inline?: boolean;
}) {
  const [own, setOwn] = useState(defaultValue);
  const current = value ?? own;
  const set = (id: string) => {
    if (value === undefined) setOwn(id);
    onChange?.(id);
  };
  const tops = categories.filter((c) => !c.parent_id);
  const picked = categories.find((c) => c.id === current);
  const topId = picked ? (picked.parent_id ?? picked.id) : "";
  const children = categories.filter((c) => c.parent_id === topId);
  const topName = (id: string) => tops.find((t) => t.id === id)?.label ?? "";

  const selects = (
    <div className={inline ? "flex flex-wrap gap-2" : "grid grid-cols-2 gap-2"}>
      <select
        aria-label="Категория"
        className={`${SELECT_CLASS} ${inline ? "w-56" : ""}`}
        value={topId}
        disabled={disabled}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">{emptyLabel}</option>
        {tops.map((t) => (
          <option key={t.id} value={t.id}>{t.label}</option>
        ))}
      </select>
      <select
        aria-label="Подкатегория"
        className={`${SELECT_CLASS} ${inline ? "w-56" : ""}`}
        value={current && children.length ? current : ""}
        disabled={disabled || !topId || children.length === 0}
        onChange={(e) => set(e.target.value || topId)}
      >
        {!topId ? <option value="">сначала категория</option> : null}
        {topId && children.length === 0 ? <option value="">нет подкатегорий</option> : null}
        {topId && children.length ? <option value={topId}>— без подкатегории —</option> : null}
        {children.map((c) => (
          <option key={c.id} value={c.id}>{c.label.slice(topName(topId).length + 3)}</option>
        ))}
      </select>
      {name ? <input type="hidden" name={name} value={current} /> : null}
    </div>
  );
  if (label === null) return selects;
  return (
    <div className="space-y-1.5">
      <FieldLabel htmlFor="">{label}</FieldLabel>
      {selects}
    </div>
  );
}
