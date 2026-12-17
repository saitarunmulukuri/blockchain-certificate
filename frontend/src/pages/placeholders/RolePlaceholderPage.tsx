import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface RolePlaceholderPageProps {
  title: string;
  description: string;
  icon: LucideIcon;
  emptyTitle: string;
  emptyDescription: string;
  actionLabel?: string;
  actionTo?: string;
  onActionClick?: () => void;
}

export function RolePlaceholderPage({
  title,
  description,
  icon: Icon,
  emptyTitle,
  emptyDescription,
  actionLabel,
  actionTo,
  onActionClick,
}: RolePlaceholderPageProps) {
  return (
    <div className="w-full flex flex-col gap-6">
      {/* ── Page Header Area ── */}
      <div className="w-full border-b border-[#E2E8F0] pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-[#040F25]">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-500 max-w-3xl leading-relaxed">
          {description}
        </p>
      </div>

      {/* ── Content / Empty State ── */}
      <div className="w-full rounded-xl border border-[#E2E8F0] bg-white p-8 sm:p-12 lg:p-16 shadow-sm text-center flex flex-col items-center justify-center min-h-[380px]">
        <div className="mx-auto flex size-14 items-center justify-center rounded-xl bg-slate-50 border border-[#E2E8F0] text-[#007EA7] mb-4 shadow-sm">
          <Icon className="size-7" aria-hidden="true" />
        </div>

        <h2 className="text-base font-semibold text-[#040F25]">
          {emptyTitle}
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-xs sm:text-sm text-slate-500 leading-relaxed">
          {emptyDescription}
        </p>

        {actionLabel && (
          <div className="mt-5 flex items-center justify-center gap-3">
            {actionTo ? (
              <Link
                to={actionTo}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg bg-[#007EA7] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors",
                  "hover:bg-[#006A8E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
                )}
              >
                <span>{actionLabel}</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={onActionClick}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg bg-[#007EA7] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors",
                  "hover:bg-[#006A8E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7]"
                )}
              >
                <span>{actionLabel}</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
