// A small square with the company's initials, so rows are easy to tell apart at a glance.
import { cn } from "@/lib/utils";

export default function CompanyAvatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .replace(/\b(ltd|limited|pvt|plc|co|inc)\b\.?/gi, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <div
      className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg border bg-muted text-sm font-medium text-muted-foreground", className)}
      aria-hidden
    >
      {initials || "?"}
    </div>
  );
}
