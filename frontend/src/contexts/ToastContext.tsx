import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
}

interface ToastContextType {
  toasts: ToastItem[];
  toast: {
    success: (message: string) => void;
    error: (message: string) => void;
    warning: (message: string) => void;
    info: (message: string) => void;
  };
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const MAX_TOASTS = 3;
const TOAST_DURATION_MS = 4000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (type: ToastType, message: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      setToasts((prev) => {
        const next = [...prev, { id, type, message }];
        if (next.length > MAX_TOASTS) {
          return next.slice(next.length - MAX_TOASTS);
        }
        return next;
      });

      setTimeout(() => {
        dismiss(id);
      }, TOAST_DURATION_MS);
    },
    [dismiss]
  );

  const toast = {
    success: useCallback((msg: string) => addToast("success", msg), [addToast]),
    error: useCallback((msg: string) => addToast("error", msg), [addToast]),
    warning: useCallback((msg: string) => addToast("warning", msg), [addToast]),
    info: useCallback((msg: string) => addToast("info", msg), [addToast]),
  };

  return (
    <ToastContext.Provider value={{ toasts, toast, dismiss }}>
      {children}
      {/* Toast viewport container at bottom-right */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none max-w-sm w-full sm:w-auto"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            role={item.type === "error" ? "alert" : "status"}
            className={cn(
              "pointer-events-auto flex items-start gap-3 rounded-lg border px-3.5 py-3 text-xs shadow-lg backdrop-blur-sm transition-all duration-200",
              "animate-in slide-in-from-bottom-3 fade-in",
              item.type === "success" &&
                "bg-emerald-50/95 border-emerald-200 text-emerald-900 shadow-emerald-500/5",
              item.type === "error" &&
                "bg-red-50/95 border-red-200 text-red-900 shadow-red-500/5",
              item.type === "warning" &&
                "bg-amber-50/95 border-amber-200 text-amber-900 shadow-amber-500/5",
              item.type === "info" &&
                "bg-slate-50/95 border-slate-200 text-slate-900 shadow-slate-500/5"
            )}
          >
            <div className="shrink-0 mt-0.5">
              {item.type === "success" && (
                <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
              )}
              {item.type === "error" && (
                <AlertCircle className="size-4 text-red-600" aria-hidden="true" />
              )}
              {item.type === "warning" && (
                <AlertTriangle className="size-4 text-amber-600" aria-hidden="true" />
              )}
              {item.type === "info" && (
                <Info className="size-4 text-[#007EA7]" aria-hidden="true" />
              )}
            </div>
            <p className="flex-1 font-medium leading-relaxed break-words">
              {item.message}
            </p>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="shrink-0 text-slate-400 hover:text-slate-700 transition-colors p-0.5 rounded focus:outline-none focus:ring-1 focus:ring-[#007EA7]"
              aria-label="Dismiss notification"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextType["toast"] {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context.toast;
}
