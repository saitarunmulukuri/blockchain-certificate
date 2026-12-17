/**
 * Placeholder — used for all unimplemented pages in Stage 1.
 * Receives the page title and icon via props.
 */
import type { LucideIcon } from "lucide-react";

interface PlaceholderProps {
  title: string;
  description?: string;
  icon: LucideIcon;
}

export default function Placeholder({
  title,
  description,
  icon: Icon,
}: PlaceholderProps) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[30px] font-bold text-foreground">{title}</h1>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>

      <div className="flex min-h-[320px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-white text-center">
        <Icon
          className="mb-4 size-10 text-muted-foreground/40"
          aria-hidden="true"
        />
        <p className="text-sm font-medium text-muted-foreground">
          {title} — Coming in next stage
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          This page is routed but not yet implemented.
        </p>
      </div>
    </div>
  );
}
