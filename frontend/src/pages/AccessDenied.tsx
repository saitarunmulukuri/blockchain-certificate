import { Link } from "react-router-dom";
import { ShieldAlert, LayoutDashboard } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AccessDenied() {
  return (
    <div className="flex min-h-[60vh] w-full flex-col items-center justify-center p-6 text-center animate-in fade-in duration-200">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-red-50 border border-red-200/80 text-red-600 shadow-xs mb-4">
        <ShieldAlert className="size-7" aria-hidden="true" />
      </div>

      <h1 className="text-xl font-bold tracking-tight text-[#040F25] sm:text-2xl">
        Access Denied
      </h1>

      <p className="mt-2 max-w-md text-sm text-slate-500 leading-relaxed">
        You don't have permission to access this page. Please return to your authorized workspace or contact your system administrator.
      </p>

      <div className="mt-6 flex items-center gap-3">
        <Button
          asChild
          className="bg-[#007EA7] hover:bg-[#006687] text-white text-xs font-semibold px-4 h-9 shadow-xs"
        >
          <Link to="/dashboard">
            <LayoutDashboard className="size-3.5 mr-1.5" aria-hidden="true" />
            Back to Dashboard
          </Link>
        </Button>
      </div>
    </div>
  );
}
