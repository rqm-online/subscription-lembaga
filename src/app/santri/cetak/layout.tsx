import type { ReactNode } from "react";

export default function CetakSantriLayout({ children }: { children: ReactNode }) {
  return (
    <div data-theme-exempt="print" className="min-h-screen print:min-h-0 bg-white text-black">
      {children}
    </div>
  );
}
