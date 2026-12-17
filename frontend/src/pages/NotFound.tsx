import { Link } from "react-router-dom";
import { FileQuestion, LayoutDashboard, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";

export default function NotFound() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="flex min-h-[60vh] w-full flex-col items-center justify-center p-6 text-center animate-in fade-in duration-200">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-slate-100 border border-[#E2E8F0] text-slate-400 shadow-xs mb-4">
        <FileQuestion className="size-7 text-[#007EA7]" aria-hidden="true" />
      </div>

      <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#007EA7] mb-1">
        404 Error
      </span>

      <h1 className="text-xl font-bold tracking-tight text-[#040F25] sm:text-2xl">
        Page not found
      </h1>

      <p className="mt-2 max-w-md text-sm text-slate-500 leading-relaxed">
        The requested page does not exist in CertVerify or may have been moved.
      </p>

      <div className="mt-6 flex items-center gap-3">
        {isAuthenticated ? (
          <Button
            asChild
            className="bg-[#007EA7] hover:bg-[#006687] text-white text-xs font-semibold px-4 h-9 shadow-xs"
          >
            <Link to="/dashboard">
              <LayoutDashboard className="size-3.5 mr-1.5" aria-hidden="true" />
              Back to Dashboard
            </Link>
          </Button>
        ) : (
          <Button
            asChild
            className="bg-[#007EA7] hover:bg-[#006687] text-white text-xs font-semibold px-4 h-9 shadow-xs"
          >
            <Link to="/">
              <Home className="size-3.5 mr-1.5" aria-hidden="true" />
              Go to Home
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
