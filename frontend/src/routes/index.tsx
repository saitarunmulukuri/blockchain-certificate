/**
 * Application router — React Router v7
 *
 * Route Structure:
 * Public:
 *   /                       → Landing page (PUBLIC)
 *   /login                  → Login page (PUBLIC)
 *
 * Protected (Authenticated):
 *   /dashboard              → Role-specific Dashboard (ADMIN, ISSUER, VERIFIER)
 *   /verify                 → Verify Certificate (ALL roles)
 *   /profile                → User Profile (ALL roles)
 *   /settings               → Application Settings (ALL roles)
 *
 * Role-Specific:
 *   /admin/issuers          → Issuers Management (ADMIN only)
 *   /admin/certificates     → Certificate Registry (ADMIN only)
 *   /issuer/register        → Register Certificate (ISSUER only)
 *   /issuer/certificates    → My Issued Certificates (ISSUER only)
 *   /issuer/revocations     → Certificate Revocations (ISSUER only)
 *   /verifier/history       → Verification History (VERIFIER only)
 *
 * Legacy Route Redirects:
 *   /users                  → /admin/issuers
 *   /certificates           → /admin/certificates or /issuer/certificates
 *   /issue                  → /issuer/register
 *   /history                → /verifier/history
 */

import {
  createBrowserRouter,
  RouterProvider,
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";
import { lazy, Suspense } from "react";

import { Layout } from "@/components/Layout";
import { useAuth } from "@/contexts/AuthContext";
import type { UserRole } from "@/types";

// ── Eager imports ─────────────────────────────────────────
import Login from "@/pages/Login";

// ── Lazy imports: Landing & Core Dashboard ────────────────
const LandingPage = lazy(() => import("@/pages/LandingPage"));
const Dashboard   = lazy(() => import("@/pages/Dashboard"));

// ── Lazy imports: Feature Pages ───────────────────────────
const AdminIssuersPage = lazy(() => import("@/pages/admin/IssuerManagement"));
const AdminCertificatesPage = lazy(() => import("@/pages/admin/AdminCertificates"));
const VerifyPage = lazy(() => import("@/pages/verifier/VerifyCertificate"));
const IssuerRegisterPage = lazy(() => import("@/pages/RegisterCertificate"));
const IssuerCertificatesPage = lazy(() => import("@/pages/issuer/IssuerCertificates"));
const IssuerRevocationsPage = lazy(() => import("@/pages/issuer/IssuerRevocations"));
const VerifierHistoryPage = lazy(() => import("@/pages/verifier/VerifierHistory"));
const ProfilePage = lazy(() => import("@/pages/Profile"));
const SettingsPage = lazy(() => import("@/pages/Settings"));
const CertificateDetailPage = lazy(() => import("@/pages/CertificateDetail"));
const AccessDeniedPage = lazy(() => import("@/pages/AccessDenied"));
const NotFoundPage = lazy(() => import("@/pages/NotFound"));

// ── Page-level loader ─────────────────────────────────────
function PageLoader() {
  return (
    <div className="flex h-64 items-center justify-center">
      <div className="size-6 animate-spin rounded-full border-2 border-[#E2E8F0] border-t-[#007EA7]" />
    </div>
  );
}

function SuspensePage({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>;
}

// ── Full-screen loader (used during auth restoration) ─────
function FullScreenLoader() {
  return (
    <div className="flex h-screen items-center justify-center bg-[#F8FAFC]">
      <div className="size-8 animate-spin rounded-full border-2 border-[#E2E8F0] border-t-[#007EA7]" />
    </div>
  );
}

// ── Auth guard ────────────────────────────────────────────
function RequireAuth({ allowedRoles }: { allowedRoles?: UserRole[] }) {
  const { isAuthenticated, isLoading, hasRole } = useAuth();
  const location = useLocation();

  if (isLoading) return <FullScreenLoader />;

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !hasRole(allowedRoles)) {
    return (
      <SuspensePage>
        <AccessDeniedPage />
      </SuspensePage>
    );
  }

  return <Outlet />;
}

// ── Certificates Redirect Helper ──────────────────────────
function CertificatesRedirect() {
  const { user } = useAuth();
  if (user?.role === "ADMIN") {
    return <Navigate to="/admin/certificates" replace />;
  }
  if (user?.role === "ISSUER") {
    return <Navigate to="/issuer/certificates" replace />;
  }
  return <Navigate to="/dashboard" replace />;
}

// ── Router Definition ─────────────────────────────────────
const router = createBrowserRouter([
  // ── Public routes ───────────────────────────────────────
  {
    path: "/",
    element: (
      <SuspensePage>
        <LandingPage />
      </SuspensePage>
    ),
  },
  {
    path: "/login",
    element: <Login />,
  },

  // ── Protected routes (Requires Authentication) ─────────
  {
    element: <RequireAuth />,
    children: [
      {
        element: <Layout />,
        children: [
          // Role-specific dashboard resolution
          {
            path: "/dashboard",
            element: (
              <SuspensePage>
                <Dashboard />
              </SuspensePage>
            ),
          },

          // ── Common Routes (ALL authenticated roles) ──────
          {
            path: "/verify",
            element: (
              <SuspensePage>
                <VerifyPage />
              </SuspensePage>
            ),
          },
          {
            path: "/profile",
            element: (
              <SuspensePage>
                <ProfilePage />
              </SuspensePage>
            ),
          },
          {
            path: "/settings",
            element: (
              <SuspensePage>
                <SettingsPage />
              </SuspensePage>
            ),
          },

          // ── ADMIN-Only Routes ───────────────────────────
          {
            element: <RequireAuth allowedRoles={["ADMIN"]} />,
            children: [
              {
                path: "/admin/issuers",
                element: (
                  <SuspensePage>
                    <AdminIssuersPage />
                  </SuspensePage>
                ),
              },
              {
                path: "/admin/certificates",
                element: (
                  <SuspensePage>
                    <AdminCertificatesPage />
                  </SuspensePage>
                ),
              },
            ],
          },

          // ── Certificate Registration (ISSUER & ADMIN) ───
          {
            element: <RequireAuth allowedRoles={["ISSUER", "ADMIN"]} />,
            children: [
              {
                path: "/issuer/register",
                element: (
                  <SuspensePage>
                    <IssuerRegisterPage />
                  </SuspensePage>
                ),
              },
            ],
          },

          // ── Certificate Detail (ISSUER & ADMIN) ─────────
          {
            element: <RequireAuth allowedRoles={["ISSUER", "ADMIN"]} />,
            children: [
              {
                path: "/certificates/:certificateId",
                element: (
                  <SuspensePage>
                    <CertificateDetailPage />
                  </SuspensePage>
                ),
              },
              {
                path: "/certificates/:id",
                element: (
                  <SuspensePage>
                    <CertificateDetailPage />
                  </SuspensePage>
                ),
              },
            ],
          },

          // ── ISSUER-Only Routes ──────────────────────────
          {
            element: <RequireAuth allowedRoles={["ISSUER"]} />,
            children: [
              {
                path: "/issuer/certificates",
                element: (
                  <SuspensePage>
                    <IssuerCertificatesPage />
                  </SuspensePage>
                ),
              },
              {
                path: "/issuer/revocations",
                element: (
                  <SuspensePage>
                    <IssuerRevocationsPage />
                  </SuspensePage>
                ),
              },
            ],
          },

          // ── Verification History Routes (VERIFIER & ADMIN) ─
          {
            element: <RequireAuth allowedRoles={["VERIFIER", "ADMIN"]} />,
            children: [
              {
                path: "/verifier/history",
                element: (
                  <SuspensePage>
                    <VerifierHistoryPage />
                  </SuspensePage>
                ),
              },
            ],
          },

          // ── Backward-Compatibility Legacy Route Redirects ─
          { path: "/users", element: <Navigate to="/admin/issuers" replace /> },
          { path: "/issue", element: <Navigate to="/issuer/register" replace /> },
          { path: "/history", element: <Navigate to="/verifier/history" replace /> },
          { path: "/certificates", element: <CertificatesRedirect /> },
          { path: "/activity", element: <Navigate to="/dashboard" replace /> },
          { path: "/system", element: <Navigate to="/dashboard" replace /> },

          // ── 404 within Protected App ────────────────────
          {
            path: "*",
            element: (
              <SuspensePage>
                <NotFoundPage />
              </SuspensePage>
            ),
          },
        ],
      },
    ],
  },

  // ── 404 at Root / Public Level ──────────────────────────
  {
    path: "*",
    element: (
      <SuspensePage>
        <NotFoundPage />
      </SuspensePage>
    ),
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
