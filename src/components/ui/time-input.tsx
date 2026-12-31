"use client";

import * as React from "react";

export interface TimeInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> {
  value: string | null | undefined;
  onValueChange: (value: string) => void;
}

/**
 * 24-hour HH:mm text input so browsers never force locale AM/PM UI.
 */
export const TimeInput = React.forwardRef<HTMLInputElement, TimeInputProps>(
  ({ value, onValueChange, onBlur, ...props }, ref) => {
    const strVal = value ?? "";

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      const isDeleting = raw.length < strVal.length;
      const digits = raw.replace(/\D/g, "").slice(0, 4);

      if (isDeleting) {
        onValueChange(raw.replace(/[^0-9:]/g, "").slice(0, 5));
        return;
      }

      if (digits.length >= 3) {
        onValueChange(`${digits.slice(0, 2)}:${digits.slice(2)}`);
      } else if (digits.length === 2 && !raw.includes(":")) {
        onValueChange(`${digits}:`);
      } else {
        onValueChange(digits);
      }
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      const digits = strVal.replace(/\D/g, "");
      if (digits.length === 4) {
        const hh = Math.min(23, parseInt(digits.slice(0, 2), 10));
        const mm = Math.min(59, parseInt(digits.slice(2, 4), 10));
        if (Number.isFinite(hh) && Number.isFinite(mm)) {
          onValueChange(`${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`);
        }
      } else if (digits.length === 0) {
        onValueChange("");
      }
      onBlur?.(e);
    };

    return (
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        maxLength={5}
        placeholder="HH:mm"
        pattern="^([01]\d|2[0-3]):[0-5]\d$"
        title="Gunakan format 24 jam HH:mm (contoh: 14:30)"
        autoComplete="off"
        {...props}
        value={strVal}
        onChange={handleChange}
        onBlur={handleBlur}
      />
    );
  }
);

TimeInput.displayName = "TimeInput";
