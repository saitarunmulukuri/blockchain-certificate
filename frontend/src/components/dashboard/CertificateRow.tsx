import { Link } from "react-router-dom";
import { FileText, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDate, truncateHex } from "@/lib/utils";
import type { CertificateListItem } from "@/types";

interface CertificateRowProps {
  cert: CertificateListItem;
}

export function CertificateRow({ cert }: CertificateRowProps) {
  return (
    <Link
      to={`/certificates/${encodeURIComponent(cert.certificateId)}`}
      className="flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100">
        <FileText className="size-4 text-slate-500" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[13px] font-medium text-foreground">
            {cert.certificateId}
          </p>
          <Badge
            variant={cert.isRevoked ? "destructive" : "success"}
            className="shrink-0"
          >
            {cert.isRevoked ? "Revoked" : "Active"}
          </Badge>
        </div>
        <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
          SHA-256: {truncateHex(cert.sha256Hex, 10, 6)} · {formatDate(cert.registeredAt)}
        </p>
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}
