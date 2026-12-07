import { Suspense } from "react";
import { Navigation } from "./navigation";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell">
      <Suspense>
        <Navigation />
      </Suspense>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
