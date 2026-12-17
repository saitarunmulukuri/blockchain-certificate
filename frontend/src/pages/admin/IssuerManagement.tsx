/**
 * IssuerManagement — Admin page for managing certificate issuers.
 *
 * Route: /admin/issuers
 * Access: strictly ADMIN role.
 *
 * Capabilities:
 *  - Real-time issuer listing with live certificate counts
 *  - Search by username or email
 *  - Status filtering (All / Active / Inactive)
 *  - Add Issuer modal with client & server validation
 *  - Activate / Deactivate with confirmation modal
 *  - View Issuer Details modal with recent certificate history
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Users,
  UserPlus,
  Search,
  RefreshCw,
  Eye,
  Power,
  PowerOff,
  AlertCircle,
  FileText,
  Building2,
} from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useToast } from "@/contexts/ToastContext";
import { formatDate } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import type { User, CertificateListItem, CertificateListData } from "@/types";

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

const USERNAME_REGEX = /^[a-zA-Z0-9_-]{3,64}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function IssuerManagement() {
  const { get, request } = useApi();
  const toast = useToast();

  // ── State ────────────────────────────────────────────────
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  // Add Issuer Modal State
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [formUsername, setFormUsername] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formConfirmPassword, setFormConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formGeneralError, setFormGeneralError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Status Change Confirmation Modal State
  const [statusTargetUser, setStatusTargetUser] = useState<User | null>(null);
  const [isStatusChanging, setIsStatusChanging] = useState(false);

  // View Issuer Details Modal State
  const [detailsUser, setDetailsUser] = useState<User | null>(null);
  const [recentCerts, setRecentCerts] = useState<CertificateListItem[]>([]);
  const [isLoadingCerts, setIsLoadingCerts] = useState(false);

  // ── Data Fetching ─────────────────────────────────────────
  const fetchIssuers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await get<{ users: User[]; total: number }>("/api/admin/users");
      if (res.success) {
        // Defensive check: ensure res.data.users exists
        const userList = Array.isArray(res.data?.users) ? res.data.users : [];
        // Filter strictly to ISSUER accounts
        const issuers = userList.filter((u) => u.role === "ISSUER");
        setUsers(issuers);
      } else {
        setError(res.error?.message || "Failed to load issuers.");
      }
    } catch {
      setError("Unable to connect to the server. Please check your connection and try again.");
    } finally {
      setIsLoading(false);
    }
  }, [get]);

  useEffect(() => {
    fetchIssuers();
  }, [fetchIssuers]);

  // Fetch recent certificates for detailed view
  const fetchRecentCertificatesForUser = useCallback(
    async (userId: number) => {
      setIsLoadingCerts(true);
      try {
        const res = await get<CertificateListData>(
          `/api/certificates?limit=5&offset=0&issuer_user_id=${userId}`
        );
        if (res.success) {
          setRecentCerts(res.data?.certificates ?? []);
        } else {
          setRecentCerts([]);
        }
      } catch {
        setRecentCerts([]);
      } finally {
        setIsLoadingCerts(false);
      }
    },
    [get]
  );

  const handleOpenDetails = (user: User) => {
    setDetailsUser(user);
    setRecentCerts([]);
    fetchRecentCertificatesForUser(user.id);
  };

  // ── Form Validation & Submission ──────────────────────────
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    const trimmedUsername = formUsername.trim();
    const trimmedEmail = formEmail.trim();

    if (!trimmedUsername) {
      errors.username = "Username is required.";
    } else if (!USERNAME_REGEX.test(trimmedUsername)) {
      errors.username =
        "Username must be 3–64 characters and contain only letters, numbers, underscores, or hyphens.";
    }

    if (!trimmedEmail) {
      errors.email = "Email address is required.";
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = "Please enter a valid email address.";
    }

    if (!formPassword) {
      errors.password = "Password is required.";
    } else if (formPassword.length < 8) {
      errors.password = "Password must be at least 8 characters.";
    }

    if (!formConfirmPassword) {
      errors.confirmPassword = "Confirm password is required.";
    } else if (formConfirmPassword !== formPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAddIssuer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormGeneralError(null);

    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const res = await request<{ user: User }>("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: formUsername.trim(),
          email: formEmail.trim(),
          password: formPassword,
          role: "ISSUER",
        }),
      });

      if (res.success) {
        // Immediate clean-up of sensitive fields
        setFormUsername("");
        setFormEmail("");
        setFormPassword("");
        setFormConfirmPassword("");
        setFieldErrors({});
        setIsAddOpen(false);

        toast.success(`Issuer account '${res.data.user.username}' was created successfully.`);
        await fetchIssuers();
      } else {
        const errorMsg = res.error.message || "Failed to create issuer.";
        if (errorMsg.toLowerCase().includes("username")) {
          setFieldErrors((prev) => ({ ...prev, username: errorMsg }));
        } else if (errorMsg.toLowerCase().includes("email")) {
          setFieldErrors((prev) => ({ ...prev, email: errorMsg }));
        } else {
          setFormGeneralError(errorMsg);
        }
      }
    } catch {
      setFormGeneralError("An unexpected error occurred while communicating with the server.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Status Change Handling ───────────────────────────────
  const handleConfirmStatusChange = async () => {
    if (!statusTargetUser || isStatusChanging) return;

    setIsStatusChanging(true);
    const newStatus = !statusTargetUser.isActive;

    try {
      const res = await request<{ user: User }>(
        `/api/admin/users/${statusTargetUser.id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: newStatus }),
        }
      );

      if (res.success) {
        setUsers((prev) =>
          prev.map((u) => (u.id === statusTargetUser.id ? { ...u, isActive: newStatus } : u))
        );

        if (detailsUser && detailsUser.id === statusTargetUser.id) {
          setDetailsUser({ ...detailsUser, isActive: newStatus });
        }

        toast.success(
          `Issuer '${statusTargetUser.username}' has been ${
            newStatus ? "activated" : "deactivated"
          }.`
        );
        setStatusTargetUser(null);
      } else {
        toast.error(res.error.message || "Failed to update issuer status.");
      }
    } catch {
      toast.error("Failed to communicate with the server to update status.");
    } finally {
      setIsStatusChanging(false);
    }
  };

  // ── Filtered & Searched Issuers ──────────────────────────
  const filteredIssuers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const matchesSearch =
        !q ||
        u.username.toLowerCase().includes(q) ||
        (u.email && u.email.toLowerCase().includes(q));
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && u.isActive) ||
        (statusFilter === "INACTIVE" && !u.isActive);
      return matchesSearch && matchesStatus;
    });
  }, [users, search, statusFilter]);

  return (
    <div className="w-full flex flex-col gap-6">
      {/* ── 1. Page Header ── */}
      <div className="flex flex-col gap-4 border-b border-[#E2E8F0] pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#040F25]">
            Issuer Management
          </h1>
          <p className="mt-1 text-sm text-slate-500 leading-relaxed max-w-2xl">
            Manage organizations and users authorized to issue certificates.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setFieldErrors({});
              setFormGeneralError(null);
              setIsAddOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#007EA7] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#006A8E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7] focus-visible:ring-offset-2"
          >
            <UserPlus className="size-4" aria-hidden="true" />
            <span>+ Add Issuer</span>
          </button>
        </div>
      </div>

      {/* ── 2. Operational Toolbar (Search & Filter) ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Search */}
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search issuers..."
            className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white pl-9 pr-3 text-xs text-[#040F25] placeholder:text-slate-400 focus:border-[#007EA7] focus:outline-none focus:ring-1 focus:ring-[#007EA7]"
            aria-label="Search issuers by username or email"
          />
        </div>

        {/* Filter & Refresh */}
        <div className="flex items-center justify-between sm:justify-end gap-3">
          <div
            className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 text-xs shadow-xs"
            role="group"
            aria-label="Filter issuers by status"
          >
            {(["ALL", "ACTIVE", "INACTIVE"] as const).map((filter) => {
              const isSelected = statusFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setStatusFilter(filter)}
                  className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                    isSelected
                      ? "bg-[#040F25] text-white"
                      : "text-slate-600 hover:text-[#040F25]"
                  }`}
                >
                  {filter === "ALL"
                    ? "All"
                    : filter === "ACTIVE"
                    ? "Active"
                    : "Inactive"}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={fetchIssuers}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-xs transition-colors hover:border-slate-300 hover:text-[#040F25] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7] disabled:opacity-50"
            aria-label="Refresh issuer list"
          >
            <RefreshCw
              className={`size-3.5 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* ── 3. Issuers Table / List ── */}
      <div className="w-full rounded-xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden">
        {isLoading ? (
          /* Table Skeleton */
          <div className="divide-y divide-[#E2E8F0]">
            <div className="hidden border-b border-[#E2E8F0] bg-slate-50/70 px-5 py-3 sm:grid sm:grid-cols-6 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Issuer</span>
              <span>Email</span>
              <span>Status</span>
              <span className="text-center">Certificates</span>
              <span>Created</span>
              <span className="text-right">Actions</span>
            </div>
            {[...Array(5)].map((_, i) => (
              <div
                key={i}
                className="flex flex-col sm:grid sm:grid-cols-6 items-start sm:items-center gap-3 px-5 py-4 animate-pulse"
              >
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-lg bg-slate-200 shrink-0" />
                  <div className="h-4 w-28 rounded bg-slate-200" />
                </div>
                <div className="h-3 w-36 rounded bg-slate-200" />
                <div className="h-4 w-16 rounded bg-slate-200" />
                <div className="h-4 w-10 rounded bg-slate-200 mx-auto" />
                <div className="h-3 w-24 rounded bg-slate-200" />
                <div className="flex justify-end gap-2 w-full sm:w-auto">
                  <div className="h-7 w-14 rounded bg-slate-200" />
                  <div className="h-7 w-20 rounded bg-slate-200" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          /* Error State */
          <div className="flex flex-col items-center justify-center gap-3 p-12 text-center">
            <div className="flex size-10 items-center justify-center rounded-full bg-red-50 text-red-600 border border-red-200">
              <AlertCircle className="size-5" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-[#040F25]">
              Unable to load issuers
            </h3>
            <p className="max-w-md text-xs text-slate-500 leading-relaxed">
              {error}
            </p>
            <button
              type="button"
              onClick={fetchIssuers}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:border-[#007EA7] hover:text-[#007EA7] transition-colors"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : filteredIssuers.length === 0 ? (
          /* Empty State */
          <div className="flex flex-col items-center justify-center gap-3 py-16 px-4 text-center">
            <div className="flex size-12 items-center justify-center rounded-xl bg-slate-50 border border-[#E2E8F0] text-slate-400 mb-1">
              <Users className="size-6" aria-hidden="true" />
            </div>
            {users.length === 0 ? (
              <>
                <h2 className="text-base font-semibold text-[#040F25]">
                  No issuers yet
                </h2>
                <p className="max-w-md text-xs text-slate-500 leading-relaxed">
                  Create an issuer account to authorize an organization to issue certificates.
                </p>
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setFieldErrors({});
                      setFormGeneralError(null);
                      setIsAddOpen(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#007EA7] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#006A8E] transition-colors"
                  >
                    <UserPlus className="size-3.5" aria-hidden="true" />
                    <span>Add Issuer</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-sm font-semibold text-[#040F25]">
                  No issuers matching criteria
                </h2>
                <p className="max-w-md text-xs text-slate-500 leading-relaxed">
                  Try adjusting your search query or status filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("ALL");
                  }}
                  className="mt-2 text-xs font-semibold text-[#007EA7] hover:underline"
                >
                  Clear search &amp; filters
                </button>
              </>
            )}
          </div>
        ) : (
          /* Real Data Table */
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="px-5 py-3">
                    Issuer
                  </th>
                  <th scope="col" className="hidden sm:table-cell px-5 py-3">
                    Email
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Status
                  </th>
                  <th scope="col" className="hidden md:table-cell px-5 py-3 text-center">
                    Certificates
                  </th>
                  <th scope="col" className="hidden lg:table-cell px-5 py-3">
                    Created
                  </th>
                  <th scope="col" className="w-[180px] min-w-[180px] px-5 py-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredIssuers.map((issuer) => {
                  const initial = issuer.username.slice(0, 2).toUpperCase();

                  return (
                    <tr
                      key={issuer.id}
                      className="transition-colors hover:bg-slate-50/60"
                    >
                      {/* Issuer */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#007EA7]/20 bg-[#007EA7]/10 font-bold text-[#007EA7] text-[11px]">
                            {initial}
                          </div>
                          <div className="min-w-0">
                            <span className="truncate font-semibold text-[#040F25] block">
                              {issuer.username}
                            </span>
                            <span className="text-[11px] text-slate-400 block sm:hidden truncate">
                              {issuer.email ?? "No email"}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Email */}
                      <td className="hidden sm:table-cell px-5 py-3.5 text-slate-600">
                        {issuer.email ?? <span className="italic text-slate-400">—</span>}
                      </td>

                      {/* Status */}
                      <td className="px-5 py-3.5">
                        <div className="inline-flex items-center gap-1.5">
                          <span
                            className={`size-2 rounded-full ${
                              issuer.isActive ? "bg-emerald-500" : "bg-slate-400"
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={`font-medium ${
                              issuer.isActive ? "text-emerald-700" : "text-slate-600"
                            }`}
                          >
                            {issuer.isActive ? "Active" : "Inactive"}
                          </span>
                        </div>
                      </td>

                      {/* Certificates */}
                      <td className="hidden md:table-cell px-5 py-3.5 text-center">
                        <span className="inline-flex items-center justify-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-[#040F25]">
                          {issuer.certificateCount ?? 0}
                        </span>
                      </td>

                      {/* Created */}
                      <td className="hidden lg:table-cell px-5 py-3.5 text-slate-500">
                        {issuer.createdAt ? formatDate(issuer.createdAt) : "—"}
                      </td>

                      {/* Actions */}
                      <td className="w-[180px] min-w-[180px] px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenDetails(issuer)}
                            className="inline-flex items-center gap-1 shrink-0 whitespace-nowrap rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 shadow-xs hover:border-[#007EA7]/40 hover:text-[#007EA7] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#007EA7]"
                            title={`View details for ${issuer.username}`}
                            aria-label={`View details for ${issuer.username}`}
                          >
                            <Eye className="size-3" aria-hidden="true" />
                            <span>View</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setStatusTargetUser(issuer)}
                            className={`inline-flex items-center gap-1 shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-medium shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 ${
                              issuer.isActive
                                ? "border-[#E2E8F0] bg-white text-slate-600 hover:border-red-300 hover:text-red-700 focus-visible:ring-red-500"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 focus-visible:ring-emerald-500"
                            }`}
                            aria-label={`${
                              issuer.isActive ? "Deactivate" : "Activate"
                            } ${issuer.username}`}
                          >
                            {issuer.isActive ? (
                              <>
                                <PowerOff className="size-3 text-slate-400 group-hover:text-red-600" aria-hidden="true" />
                                <span>Deactivate</span>
                              </>
                            ) : (
                              <>
                                <Power className="size-3 text-emerald-600" aria-hidden="true" />
                                <span>Activate</span>
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── 4. Add Issuer Modal ── */}
      <Dialog
        open={isAddOpen}
        onOpenChange={(open) => {
          if (!isSubmitting) {
            setIsAddOpen(open);
            if (!open) {
              setFormPassword("");
              setFormConfirmPassword("");
            }
          }
        }}
        className="max-w-lg"
      >
        <DialogContent>
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-lg bg-[#007EA7]/10 text-[#007EA7]">
                <UserPlus className="size-4" />
              </div>
              <DialogTitle>Add New Issuer</DialogTitle>
            </div>
            <DialogDescription>
              Create an authorized issuer account to issue and manage certificates on the blockchain.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddIssuer} className="mt-4 flex flex-col gap-4">
            {formGeneralError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{formGeneralError}</span>
              </div>
            )}

            {/* Username / Organization Identifier */}
            <div>
              <label
                htmlFor="issuer-username"
                className="block text-xs font-semibold text-[#040F25] mb-1"
              >
                Username / Organization Identifier <span className="text-red-500">*</span>
              </label>
              <input
                id="issuer-username"
                type="text"
                value={formUsername}
                onChange={(e) => {
                  setFormUsername(e.target.value);
                  if (fieldErrors.username) {
                    setFieldErrors((prev) => ({ ...prev, username: "" }));
                  }
                }}
                placeholder="e.g. mit-registrar, stanford-office"
                className={`h-9 w-full rounded-lg border bg-white px-3 text-xs text-[#040F25] placeholder:text-slate-400 focus:outline-none focus:ring-1 ${
                  fieldErrors.username
                    ? "border-red-300 focus:border-red-500 focus:ring-red-500"
                    : "border-[#E2E8F0] focus:border-[#007EA7] focus:ring-[#007EA7]"
                }`}
                disabled={isSubmitting}
                autoComplete="off"
              />
              {fieldErrors.username ? (
                <p className="mt-1 text-[11px] text-red-600 leading-tight">
                  {fieldErrors.username}
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-slate-400 leading-tight">
                  3–64 characters. Letters, numbers, underscores, or hyphens.
                </p>
              )}
            </div>

            {/* Email */}
            <div>
              <label
                htmlFor="issuer-email"
                className="block text-xs font-semibold text-[#040F25] mb-1"
              >
                Organization Email Address <span className="text-red-500">*</span>
              </label>
              <input
                id="issuer-email"
                type="email"
                value={formEmail}
                onChange={(e) => {
                  setFormEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: "" }));
                  }
                }}
                placeholder="e.g. registrar@mit.edu"
                className={`h-9 w-full rounded-lg border bg-white px-3 text-xs text-[#040F25] placeholder:text-slate-400 focus:outline-none focus:ring-1 ${
                  fieldErrors.email
                    ? "border-red-300 focus:border-red-500 focus:ring-red-500"
                    : "border-[#E2E8F0] focus:border-[#007EA7] focus:ring-[#007EA7]"
                }`}
                disabled={isSubmitting}
                autoComplete="off"
              />
              {fieldErrors.email && (
                <p className="mt-1 text-[11px] text-red-600 leading-tight">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="issuer-password"
                className="block text-xs font-semibold text-[#040F25] mb-1"
              >
                Account Password <span className="text-red-500">*</span>
              </label>
              <input
                id="issuer-password"
                type="password"
                value={formPassword}
                onChange={(e) => {
                  setFormPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: "" }));
                  }
                }}
                placeholder="At least 8 characters"
                className={`h-9 w-full rounded-lg border bg-white px-3 text-xs text-[#040F25] placeholder:text-slate-400 focus:outline-none focus:ring-1 ${
                  fieldErrors.password
                    ? "border-red-300 focus:border-red-500 focus:ring-red-500"
                    : "border-[#E2E8F0] focus:border-[#007EA7] focus:ring-[#007EA7]"
                }`}
                disabled={isSubmitting}
                autoComplete="new-password"
              />
              {fieldErrors.password && (
                <p className="mt-1 text-[11px] text-red-600 leading-tight">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            {/* Confirm Password */}
            <div>
              <label
                htmlFor="issuer-confirm-password"
                className="block text-xs font-semibold text-[#040F25] mb-1"
              >
                Confirm Password <span className="text-red-500">*</span>
              </label>
              <input
                id="issuer-confirm-password"
                type="password"
                value={formConfirmPassword}
                onChange={(e) => {
                  setFormConfirmPassword(e.target.value);
                  if (fieldErrors.confirmPassword) {
                    setFieldErrors((prev) => ({ ...prev, confirmPassword: "" }));
                  }
                }}
                placeholder="Re-enter password"
                className={`h-9 w-full rounded-lg border bg-white px-3 text-xs text-[#040F25] placeholder:text-slate-400 focus:outline-none focus:ring-1 ${
                  fieldErrors.confirmPassword
                    ? "border-red-300 focus:border-red-500 focus:ring-red-500"
                    : "border-[#E2E8F0] focus:border-[#007EA7] focus:ring-[#007EA7]"
                }`}
                disabled={isSubmitting}
                autoComplete="new-password"
              />
              {fieldErrors.confirmPassword && (
                <p className="mt-1 text-[11px] text-red-600 leading-tight">
                  {fieldErrors.confirmPassword}
                </p>
              )}
            </div>

            <DialogFooter className="mt-4 pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => {
                  setIsAddOpen(false);
                  setFormPassword("");
                  setFormConfirmPassword("");
                }}
                disabled={isSubmitting}
                className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#007EA7] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#006A8E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007EA7] disabled:opacity-50"
              >
                {isSubmitting && (
                  <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>{isSubmitting ? "Creating Issuer..." : "Create Issuer Account"}</span>
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── 5. Status Confirmation Dialog ── */}
      <Dialog
        open={statusTargetUser !== null}
        onOpenChange={(open) => {
          if (!isStatusChanging && !open) setStatusTargetUser(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div
                className={`flex size-8 items-center justify-center rounded-lg ${
                  statusTargetUser?.isActive
                    ? "bg-red-50 text-red-600"
                    : "bg-emerald-50 text-emerald-600"
                }`}
              >
                {statusTargetUser?.isActive ? (
                  <PowerOff className="size-4" />
                ) : (
                  <Power className="size-4" />
                )}
              </div>
              <DialogTitle>
                {statusTargetUser?.isActive
                  ? "Deactivate issuer?"
                  : "Activate issuer?"}
              </DialogTitle>
            </div>
            <DialogDescription>
              {statusTargetUser?.isActive
                ? "This issuer will no longer be able to sign in or issue certificates. Any certificates already registered on the blockchain remain unaffected."
                : "This issuer will be permitted to sign in and issue certificates on the blockchain."}
            </DialogDescription>
          </DialogHeader>

          {statusTargetUser && (
            <div className="my-3 rounded-lg border border-[#E2E8F0] bg-slate-50 p-3 text-xs">
              <p className="font-semibold text-[#040F25]">
                {statusTargetUser.username}
              </p>
              <p className="text-slate-500 mt-0.5">
                {statusTargetUser.email ?? "No email address registered"}
              </p>
            </div>
          )}

          <DialogFooter className="mt-4">
            <button
              type="button"
              onClick={() => setStatusTargetUser(null)}
              disabled={isStatusChanging}
              className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmStatusChange}
              disabled={isStatusChanging}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:opacity-50 ${
                statusTargetUser?.isActive
                  ? "bg-red-600 hover:bg-red-700 focus-visible:ring-red-600"
                  : "bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-600"
              }`}
            >
              {isStatusChanging && (
                <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>
                {isStatusChanging
                  ? (statusTargetUser?.isActive ? "Deactivating..." : "Activating...")
                  : (statusTargetUser?.isActive ? "Deactivate Issuer" : "Activate Issuer")}
              </span>
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 6. Issuer Details Modal ── */}
      <Dialog
        open={detailsUser !== null}
        onOpenChange={(open) => {
          if (!open) setDetailsUser(null);
        }}
        className="max-w-xl"
      >
        <DialogContent>
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-lg bg-[#007EA7]/10 text-[#007EA7]">
                <Building2 className="size-4" />
              </div>
              <DialogTitle>Issuer Details</DialogTitle>
            </div>
            <DialogDescription>
              Account credentials, authorization status, and certificate issuance record.
            </DialogDescription>
          </DialogHeader>

          {detailsUser && (
            <div className="mt-4 flex flex-col gap-5 text-xs">
              {/* Profile Card */}
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-slate-50/60 p-4">
                <div>
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                    Organization / Issuer
                  </span>
                  <span className="font-bold text-[#040F25] text-sm mt-0.5 block">
                    {detailsUser.username}
                  </span>
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                    Account Status
                  </span>
                  <div className="inline-flex items-center gap-1.5 mt-1">
                    <span
                      className={`size-2 rounded-full ${
                        detailsUser.isActive ? "bg-emerald-500" : "bg-slate-400"
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      className={`font-semibold ${
                        detailsUser.isActive ? "text-emerald-700" : "text-slate-600"
                      }`}
                    >
                      {detailsUser.isActive ? "Active (Authorized)" : "Inactive (Suspended)"}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                    Email Address
                  </span>
                  <span className="font-medium text-slate-700 mt-0.5 block truncate">
                    {detailsUser.email ?? "—"}
                  </span>
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                    Registered Certificates
                  </span>
                  <span className="font-bold text-[#007EA7] mt-0.5 block text-sm">
                    {detailsUser.certificateCount ?? 0}
                  </span>
                </div>

                <div className="col-span-2 pt-2 border-t border-[#E2E8F0]">
                  <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                    Account Created
                  </span>
                  <span className="text-slate-600 mt-0.5 block">
                    {detailsUser.createdAt ? formatDate(detailsUser.createdAt) : "—"}
                  </span>
                </div>
              </div>

              {/* Recent Certificates Section */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Recent Certificates
                  </h3>
                  {isLoadingCerts && (
                    <RefreshCw className="size-3 animate-spin text-slate-400" />
                  )}
                </div>

                {isLoadingCerts ? (
                  <div className="rounded-lg border border-[#E2E8F0] p-4 text-center text-slate-400 text-xs animate-pulse">
                    Loading certificate history…
                  </div>
                ) : recentCerts.length === 0 ? (
                  <div className="rounded-lg border border-[#E2E8F0] bg-slate-50/50 p-4 text-center text-slate-500 text-xs">
                    No certificates registered by this issuer yet.
                  </div>
                ) : (
                  <div className="rounded-lg border border-[#E2E8F0] overflow-hidden divide-y divide-[#E2E8F0]">
                    {recentCerts.map((cert) => (
                      <div
                        key={cert.certificateId}
                        className="flex items-center justify-between p-3 hover:bg-slate-50/50 transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="size-3.5 text-slate-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="font-mono font-medium text-[#040F25] truncate">
                              {cert.certificateId}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {cert.originalFilename}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              cert.isRevoked
                                ? "bg-red-50 text-red-700 border border-red-200"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {cert.isRevoked ? "Revoked" : "Active"}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {formatDate(cert.registeredAt)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter className="mt-5 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setDetailsUser(null)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Close
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
