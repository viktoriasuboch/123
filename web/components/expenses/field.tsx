import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

export function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <Label htmlFor={htmlFor} className="text-xs uppercase tracking-widest text-muted-foreground">
      {children}
    </Label>
  );
}

export function TextField({
  name,
  label,
  defaultValue,
  required,
  type = "text",
  placeholder,
  inputMode,
}: {
  name: string;
  label: string;
  defaultValue?: string | null;
  required?: boolean;
  type?: string;
  placeholder?: string;
  inputMode?: "decimal" | "text";
}) {
  return (
    <div className="space-y-1.5">
      <FieldLabel htmlFor={name}>
        {label}
        {required ? " *" : ""}
      </FieldLabel>
      <Input
        id={name}
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        defaultValue={defaultValue ?? ""}
        inputMode={inputMode}
      />
    </div>
  );
}

export function SelectField({
  name,
  label,
  defaultValue,
  options,
  allowEmpty,
}: {
  name: string;
  label: string;
  defaultValue?: string | null;
  options: Array<{ value: string; label: string }>;
  allowEmpty?: string;
}) {
  return (
    <div className="space-y-1.5">
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <select id={name} name={name} defaultValue={defaultValue ?? ""} className={SELECT_CLASS}>
        {allowEmpty !== undefined ? <option value="">{allowEmpty}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
