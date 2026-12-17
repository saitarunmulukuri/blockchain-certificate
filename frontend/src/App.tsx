import { AuthProvider } from "@/contexts/AuthContext";
import { HealthProvider } from "@/contexts/HealthContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { AppRouter } from "@/routes";

/**
 * App — Root component.
 * Wraps the entire tree with global context providers.
 */
export default function App() {
  return (
    <HealthProvider>
      <AuthProvider>
        <ToastProvider>
          <AppRouter />
        </ToastProvider>
      </AuthProvider>
    </HealthProvider>
  );
}
