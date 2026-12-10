export interface TextInputProps {
  label: string;
  value: string;
  onChange(value: string): void;
  onBlur?(value: string): void;
  type?: string;
  readOnly?: boolean;
}

export function TextInput({
  label,
  value,
  onChange,
  onBlur,
  type = 'text',
  readOnly = false
}: TextInputProps) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type={type}
        value={value}
        readOnly={readOnly}
        onChange={(event) => onChange(event.target.value)}
        onBlur={(event) => onBlur?.(event.target.value)}
      />
    </label>
  );
}

export interface NumberInputProps {
  label: string;
  value: number;
  onChange(value: number): void;
  emptyWhenZero?: boolean;
}

export function NumberInput({
  label,
  value,
  onChange,
  emptyWhenZero = false
}: NumberInputProps) {
  const inputValue = emptyWhenZero && value === 0 ? '' : String(value);

  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" value={inputValue} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

export interface SelectInputOption {
  label: string;
  value: string;
  disabled?: boolean;
  hidden?: boolean;
}

export interface SelectInputProps {
  label: string;
  value: string;
  options: SelectInputOption[];
  onChange(value: string): void;
  disabled?: boolean;
}

export function SelectInput({
  label,
  value,
  options,
  onChange,
  disabled = false
}: SelectInputProps) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled} hidden={option.hidden}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export interface TextAreaProps {
  label: string;
  value: string;
  onChange(value: string): void;
}

export function TextArea({ label, value, onChange }: TextAreaProps) {
  return (
    <label className="field textarea">
      <span>{label}</span>
      <textarea value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

export interface CheckRowItem {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange(value: boolean): void;
}

export function CheckRow({ items }: { items: CheckRowItem[] }) {
  return (
    <div className="check-row">
      {items.map((item) => (
        <label key={item.label}>
          <input
            type="checkbox"
            checked={item.checked}
            disabled={item.disabled}
            onChange={(event) => item.onChange(event.target.checked)}
          />
          <span>{item.label}</span>
        </label>
      ))}
    </div>
  );
}
