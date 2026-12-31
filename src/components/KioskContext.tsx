"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { FeatureKey } from "@/lib/features";

const KioskFeatureContext = createContext<FeatureKey[]>([]);

export function KioskFeatureProvider({
  lockedFeatures,
  children,
}: {
  lockedFeatures: FeatureKey[];
  children: ReactNode;
}) {
  return (
    <KioskFeatureContext.Provider value={lockedFeatures}>
      {children}
    </KioskFeatureContext.Provider>
  );
}

export function useKioskLockedFeatures(): FeatureKey[] {
  return useContext(KioskFeatureContext);
}
