import type { VerificationMethod } from "@/types";
import { Link2, Database } from "lucide-react";
import { cn } from "@/lib/utils";

interface MethodSelectorProps {
  value: VerificationMethod;
  onChange: (method: VerificationMethod) => void;
  label?: string;
  disabled?: boolean;
  showMetadata?: boolean;
  className?: string;
}

export function MethodSelector({
  value,
  onChange,
  label = "Verification Method",
  disabled = false,
  showMetadata = true,
  className,
}: MethodSelectorProps) {
  const isBlockchain = value === "BLOCKCHAIN";

  return (
    <div className={cn("space-y-2", className)}>
      {label && (
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
          {label}
        </label>
      )}

      {/* Segmented Control */}
      <div
        className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg border border-[#E2E8F0]"
        role="radiogroup"
        aria-label={label}
      >
        <button
          type="button"
          role="radio"
          aria-checked={isBlockchain}
          disabled={disabled}
          onClick={() => onChange("BLOCKCHAIN")}
          className={cn(
            "flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold transition-all select-none",
            isBlockchain
              ? "bg-white text-[#040F25] shadow-xs border border-[#E2E8F0]"
              : "text-slate-600 hover:text-[#040F25]",
            disabled && "opacity-50 cursor-not-allowed"
          )}
        >
          <Link2
            className={cn(
              "size-3.5 shrink-0 transition-colors",
              isBlockchain ? "text-[#007EA7]" : "text-slate-400"
            )}
            aria-hidden="true"
          />
          <span>Blockchain</span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={!isBlockchain}
          disabled={disabled}
          onClick={() => onChange("DATABASE")}
          className={cn(
            "flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold transition-all select-none",
            !isBlockchain
              ? "bg-white text-[#040F25] shadow-xs border border-[#E2E8F0]"
              : "text-slate-600 hover:text-[#040F25]",
            disabled && "opacity-50 cursor-not-allowed"
          )}
        >
          <Database
            className={cn(
              "size-3.5 shrink-0 transition-colors",
              !isBlockchain ? "text-[#007EA7]" : "text-slate-400"
            )}
            aria-hidden="true"
          />
          <span>Conventional Database</span>
        </button>
      </div>

      {/* Implementation Context Info */}
      {showMetadata && (
        <div className="flex flex-wrap items-center justify-between gap-y-1 gap-x-3 text-[11px] text-slate-500 bg-slate-50/70 px-3 py-1.5 rounded-md border border-[#E2E8F0]">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">Trusted Record:</span>
            <span className="font-semibold text-slate-700">
              {isBlockchain ? "Smart Contract" : "SQLite Database"}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">Verification Source:</span>
            <span className="font-semibold text-slate-700">
              {isBlockchain ? "Blockchain Ledger" : "Centralized Database"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
