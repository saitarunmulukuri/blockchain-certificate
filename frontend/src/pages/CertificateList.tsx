import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  FileText, ChevronRight, RefreshCw, Search,
  CheckCircle, XCircle, ChevronLeft, AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/dashboard/ErrorState";
import { useCertificates } from "@/hooks/useCertificates";
import { useAuth } from "@/contexts/AuthContext";
import { formatDate, truncateHex } from "@/lib/utils";

const PAGE_SIZE = 20;

export default function CertificateList() {
  const { user } = useAuth();
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const { certificates, total, isLoading, error, refresh, fetchPage } =
    useCertificates(PAGE_SIZE, 0);

  const onPageChange = (newPage: number) => {
    setPage(newPage);
    fetchPage(PAGE_SIZE, newPage * PAGE_SIZE);
  };

  // Client-side search on current page
  const filtered = useMemo(() => {
    if (!search.trim()) return certificates;
    const q = search.toLowerCase();
    return certificates.filter(
      c =>
        c.certificateId.toLowerCase().includes(q) ||
        c.originalFilename.toLowerCase().includes(q) ||
        c.sha256Hex.toLowerCase().includes(q)
    );
  }, [certificates, search]);

  const totalPages = Math.ceil(total / PAGE_SIZE);
  const isIssuer = user?.role === "ISSUER";

  return (
    <div className="w-full flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[30px] font-bold text-foreground">
            {isIssuer ? "My Certificates" : "Certificate Registry"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isLoading
              ? "Loading…"
              : `${total.toLocaleString()} certificate${total !== 1 ? "s" : ""} registered`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={refresh} disabled={isLoading}>
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {(user?.role === "ADMIN" || user?.role === "ISSUER") && (
            <Button asChild size="sm">
              <Link to="/issue">Register New</Link>
            </Button>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          placeholder="Search by certificate ID, filename, or hash…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="h-9 w-full rounded-md border border-input bg-white pl-9 pr-3 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          aria-label="Search certificates"
        />
        {search && (
          <p className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
            {filtered.length} match{filtered.length !== 1 ? "es" : ""}
          </p>
        )}
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-white">
        {isLoading ? (
          <div className="divide-y divide-border">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3.5">
                <Skeleton className="size-9 rounded-lg" />
                <div className="flex-1">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="mt-1.5 h-3 w-72" />
                </div>
                <Skeleton className="h-5 w-14 rounded-md" />
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <FileText className="size-10 text-muted-foreground/30" aria-hidden="true" />
            {search ? (
              <>
                <p className="text-sm font-medium text-foreground">No matches found</p>
                <p className="text-sm text-muted-foreground">Try a different search term</p>
                <Button variant="outline" size="sm" onClick={() => setSearch("")}>Clear search</Button>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-foreground">No certificates yet</p>
                <p className="text-sm text-muted-foreground">Registered certificates will appear here.</p>
              </>
            )}
          </div>
        ) : (
          <>
            {/* Table header — hidden on mobile */}
            <div className="hidden border-b border-border px-4 py-2.5 sm:grid sm:grid-cols-[1fr_auto_auto_auto] sm:gap-4">
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Certificate</span>
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Hash (truncated)</span>
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Registered</span>
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Status</span>
            </div>

            <div className="divide-y divide-border">
              {filtered.map(cert => (
                <Link
                  key={cert.certificateId}
                  to={`/certificates/${encodeURIComponent(cert.certificateId)}`}
                  className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring sm:grid sm:grid-cols-[1fr_auto_auto_auto] sm:gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-50">
                      <FileText className="size-4 text-slate-500" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-foreground">
                        {cert.certificateId}
                      </p>
                      <p className="truncate text-[12px] text-muted-foreground">
                        {cert.originalFilename}
                      </p>
                    </div>
                  </div>
                  <p className="hidden font-mono text-[11px] text-muted-foreground sm:block">
                    {truncateHex(cert.sha256Hex, 8, 6)}
                  </p>
                  <p className="hidden text-[12px] text-muted-foreground sm:block whitespace-nowrap">
                    {formatDate(cert.registeredAt)}
                  </p>
                  <div className="flex items-center gap-2">
                    {cert.chainStatus === "NOT_ON_CURRENT_CHAIN" ? (
                      <Badge variant="warning">
                        <AlertTriangle className="size-3" />Not on Chain
                      </Badge>
                    ) : cert.isRevoked ? (
                      <Badge variant="destructive">
                        <XCircle className="size-3" />Revoked
                      </Badge>
                    ) : (
                      <Badge variant="success">
                        <CheckCircle className="size-3" />Active
                      </Badge>
                    )}
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                  </div>
                </Link>
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && !search && (
              <div className="flex items-center justify-between border-t border-border px-4 py-3">
                <p className="text-[12px] text-muted-foreground">
                  Page {page + 1} of {totalPages} · {total} total
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline" size="sm"
                    onClick={() => onPageChange(page - 1)}
                    disabled={page === 0 || isLoading}
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="size-3.5" />
                    Prev
                  </Button>
                  <Button
                    variant="outline" size="sm"
                    onClick={() => onPageChange(page + 1)}
                    disabled={page >= totalPages - 1 || isLoading}
                    aria-label="Next page"
                  >
                    Next
                    <ChevronRight className="size-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
