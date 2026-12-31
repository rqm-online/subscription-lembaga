"use client";

import * as React from "react";
import { formatNominal, parseNominal } from "@/lib/utils";

export interface NominalInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> {
  value: number | string | null | undefined;
  onValueChange: (value: number) => void;
  allowZero?: boolean;
}

/**
 * Controlled Rupiah numeric input that auto-formats thousands with dots (10.000)
 * while emitting pure integer numbers to callers.
 */
export const NominalInput = React.forwardRef<HTMLInputElement, NominalInputProps>(
  ({ value, onValueChange, allowZero = false, ...props }, ref) => {
    const numericVal = parseNominal(value);
    const displayValue = numericVal === 0 ? (allowZero && value !== "" && value !== null && value !== undefined ? "0" : "") : formatNominal(numericVal);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const nextNumeric = parseNominal(e.target.value);
      onValueChange(nextNumeric);
    };

    return (
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        {...props}
        value={displayValue}
        onChange={handleChange}
      />
    );
  }
);

NominalInput.displayName = "NominalInput";
