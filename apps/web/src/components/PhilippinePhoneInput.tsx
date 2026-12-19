"use client";

import "intl-tel-input/styles";

type PhilippinePhoneInputProps = {
  id: string;
  value: string;
  onChange: (_value: string) => void;
  autoComplete?: string;
  ariaDescribedBy?: string;
  className?: string;
  placeholder?: string;
  required?: boolean;
};

export function PhilippinePhoneInput({ id, value, onChange, autoComplete = "tel", ariaDescribedBy, className, placeholder, required = false }: PhilippinePhoneInputProps) {
  return (
    <div className="mt-1 flex w-full rounded border border-outline-variant/30 bg-surface-container-lowest">
      <span className="flex items-center border-r border-outline-variant/30 px-3 text-sm text-on-surface-variant">+63</span>
      <input
        id={id}
        className={className ?? "min-w-0 flex-1 rounded-e px-3 py-2 text-sm outline-none"}
        autoComplete={autoComplete}
        inputMode="tel"
        aria-label="Mobile number"
        aria-describedby={ariaDescribedBy}
        placeholder={placeholder}
        required={required}
        type="tel"
        value={value.replace(/^\+63/, "")}
        onChange={(event) => onChange(`+63${event.target.value.replace(/\D/g, "")}`)}
      />
    </div>
  );
}
