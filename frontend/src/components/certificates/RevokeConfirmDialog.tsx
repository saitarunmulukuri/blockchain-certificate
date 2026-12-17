/**
 * RevokeConfirmDialog.tsx
 *
 * Explicit confirmation dialog for permanent blockchain certificate revocation.
 * Calls POST /api/certificates/:id/revoke upon confirmation.
 */
import { useState } from "react";
import { AlertTriangle, Loader2, ShieldOff } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useApi } from "@/hooks/useApi";

interface RevokeResult {
  certificateId: string;
  txHash: string;
  blockNumber: number;
  revokedAt: string;
}

interface RevokeConfirmDialogProps {
  certificateId: string | null;
  recipientName?: string | null;
  issuerUsername?: string | null;
  status?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRevoked: (result?: RevokeResult) => void;
}

export function RevokeConfirmDialog({
  certificateId,
  recipientName,
  issuerUsername,
  status = "VALID",
  open,
  onOpenChange,
  onRevoked,
}: RevokeConfirmDialogProps) {
  const { request } = useApi();
  const [isRevoking, setIsRevoking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!certificateId) return null;

  const handleConfirm = async () => {
    if (isRevoking) return;
    setIsRevoking(true);
    setErrorMessage(null);

    try {
      const res = await request<RevokeResult>(
        `/api/certificates/${encodeURIComponent(certificateId)}/revoke`,
        { method: "POST" }
      );

      if (res.success) {
        setIsRevoking(false);
        onOpenChange(false);
        onRevoked(res.data);
      } else {
        setErrorMessage(
          (res as { success: false; error: { message: string } }).error?.message ||
            "Revocation failed. Please verify that you have permission."
        );
        setIsRevoking(false);
      }
    } catch {
      setErrorMessage("Network error. Unable to communicate with the server.");
      setIsRevoking(false);
    }
  };

  const handleClose = () => {
    if (!isRevoking) {
      setErrorMessage(null);
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md bg-white border-[#E2E8F0] p-6 shadow-xl">
        <DialogHeader>
          <div className="flex items-center gap-2 text-red-600">
            <ShieldOff className="size-5" aria-hidden="true" />
            <DialogTitle className="text-base font-semibold text-[#040F25]">
              Revoke Certificate
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-slate-600 mt-1 leading-relaxed">
            Revoking this certificate will mark it as revoked in the certificate registry.
            Future verification attempts will report it as <strong>REVOKED</strong>.
          </DialogDescription>
        </DialogHeader>

        {/* Certificate Identification Box */}
        <div className="my-3 rounded-lg border border-[#E2E8F0] bg-slate-50/80 p-3.5 text-xs divide-y divide-slate-200/70">
          <div className="pb-2 flex justify-between items-center">
            <span className="text-slate-500 font-medium">Certificate ID</span>
            <span className="font-mono font-bold text-[#040F25] text-[11px] break-all max-w-[220px] text-right">
              {certificateId}
            </span>
          </div>

          {recipientName && (
            <div className="py-2 flex justify-between items-center">
              <span className="text-slate-500 font-medium">Certificate Holder</span>
              <span className="font-medium text-slate-800 text-[11px] truncate max-w-[200px]">
                {recipientName}
              </span>
            </div>
          )}

          {issuerUsername && (
            <div className="py-2 flex justify-between items-center">
              <span className="text-slate-500 font-medium">Issuer</span>
              <span className="font-medium text-slate-800 text-[11px] truncate max-w-[200px]">
                {issuerUsername}
              </span>
            </div>
          )}

          <div className="pt-2 flex justify-between items-center">
            <span className="text-slate-500 font-medium">Current Status</span>
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 text-[10px]">
              {status}
            </span>
          </div>
        </div>

        {/* Restrained Warning Notice */}
        <div className="rounded-md border border-amber-200 bg-amber-50/80 p-2.5 text-[11px] text-amber-900 flex items-start gap-2">
          <AlertTriangle className="size-4 shrink-0 text-amber-600 mt-0.5" aria-hidden="true" />
          <p className="leading-normal">
            This action is permanent and irreversible. An immutable revocation record will be mined on the blockchain ledger.
          </p>
        </div>

        {errorMessage && (
          <div className="mt-2 rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700" role="alert">
            {errorMessage}
          </div>
        )}

        <DialogFooter className="mt-4 flex gap-2 sm:justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleClose}
            disabled={isRevoking}
            className="h-8 text-xs border-[#E2E8F0]"
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleConfirm}
            disabled={isRevoking}
            className="h-8 min-w-[140px] text-xs bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500"
          >
            {isRevoking ? (
              <>
                <Loader2 className="size-3.5 animate-spin mr-1.5" />
                Revoking…
              </>
            ) : (
              <>
                <ShieldOff className="size-3.5 mr-1.5" />
                Confirm Revocation
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
