import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold transition-colors select-none",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[#007EA7] text-white",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground",
        outline:
          "border-border text-foreground bg-transparent",
        destructive:
          "border-transparent bg-destructive/10 text-destructive border-destructive/20",
        success:
          "border-transparent bg-emerald-50 text-emerald-700 border-emerald-200",
        warning:
          "border-transparent bg-amber-50 text-amber-700 border-amber-200",
        info:
          "border-transparent bg-sky-50 text-sky-700 border-sky-200",
        // Role badges
        admin:
          "border-transparent bg-violet-50 text-violet-700 border-violet-200",
        issuer:
          "border-transparent bg-blue-50 text-blue-700 border-blue-200",
        verifier:
          "border-transparent bg-slate-100 text-slate-600 border-slate-200",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

/** Returns the appropriate badge variant for a user role string */
export function roleBadgeVariant(
  role: string
): BadgeProps["variant"] {
  switch (role) {
    case "ADMIN":    return "admin";
    case "ISSUER":   return "issuer";
    case "VERIFIER": return "verifier";
    default:         return "outline";
  }
}

export { Badge, badgeVariants };
