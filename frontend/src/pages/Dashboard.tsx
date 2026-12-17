import { useAuth } from "@/contexts/AuthContext";
import { AdminDashboard } from "./dashboard/AdminDashboard";
import { IssuerDashboard } from "./dashboard/IssuerDashboard";
import { VerifierDashboard } from "./dashboard/VerifierDashboard";

export default function Dashboard() {
  const { user } = useAuth();

  if (!user) return null;

  switch (user.role) {
    case "ADMIN":    return <AdminDashboard />;
    case "ISSUER":   return <IssuerDashboard />;
    case "VERIFIER": return <VerifierDashboard />;
    default:         return null;
  }
}
