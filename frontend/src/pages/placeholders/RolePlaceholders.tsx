import {
  Users,
  FolderOpen,
  ShieldCheck,
  FilePlus,
  FileX,
  History,
  User,
  Settings,
} from "lucide-react";
import { RolePlaceholderPage } from "./RolePlaceholderPage";

/** /admin/issuers — ADMIN only */
export function AdminIssuersPage() {
  return (
    <RolePlaceholderPage
      title="Issuer Management"
      description="Manage authorized certificate issuers, organizations, and access credentials."
      icon={Users}
      emptyTitle="No issuers registered yet"
      emptyDescription="Authorized organizations with permission to issue certificates on the blockchain will appear here."
      actionLabel="Add Issuer"
      actionTo="/admin/issuers"
    />
  );
}

/** /admin/certificates — ADMIN only */
export function AdminCertificatesPage() {
  return (
    <RolePlaceholderPage
      title="Certificate Registry"
      description="System-wide record of all certificates registered on the blockchain."
      icon={FolderOpen}
      emptyTitle="No certificates registered yet"
      emptyDescription="Certificates issued by authorized organizations across the platform will appear here."
      actionLabel="Verify a Certificate"
      actionTo="/verify"
    />
  );
}

/** /verify — ALL authenticated roles */
export function VerifyPage() {
  return (
    <RolePlaceholderPage
      title="Verify Certificate"
      description="Verify certificate authenticity and revocation status against the blockchain."
      icon={ShieldCheck}
      emptyTitle="Certificate Verification"
      emptyDescription="Upload a certificate document or enter a certificate ID to check its validity on the blockchain."
      actionLabel="Check Certificate"
      actionTo="/verify"
    />
  );
}

/** /issuer/register — ISSUER only */
export function IssuerRegisterPage() {
  return (
    <RolePlaceholderPage
      title="Register Certificate"
      description="Upload documents to compute their SHA-256 hash and record them on the blockchain."
      icon={FilePlus}
      emptyTitle="New Certificate Registration"
      emptyDescription="Upload a certificate file to register its cryptographic hash on the blockchain ledger."
      actionLabel="Register Certificate"
      actionTo="/issuer/register"
    />
  );
}

/** /issuer/certificates — ISSUER only */
export function IssuerCertificatesPage() {
  return (
    <RolePlaceholderPage
      title="My Certificates"
      description="View and manage certificates issued under your account."
      icon={FolderOpen}
      emptyTitle="No certificates issued yet"
      emptyDescription="Certificates you register on the blockchain will be listed here."
      actionLabel="Register Your First Certificate"
      actionTo="/issuer/register"
    />
  );
}

/** /issuer/revocations — ISSUER only */
export function IssuerRevocationsPage() {
  return (
    <RolePlaceholderPage
      title="Revocations"
      description="Review and manage revoked certificates issued by your account."
      icon={FileX}
      emptyTitle="No revocations on record"
      emptyDescription="Certificates you have revoked will be listed here."
    />
  );
}

/** /verifier/history — VERIFIER only */
export function VerifierHistoryPage() {
  return (
    <RolePlaceholderPage
      title="Verification History"
      description="Audit log of all certificate verification checks performed by your account."
      icon={History}
      emptyTitle="No verification history yet"
      emptyDescription="Verification checks you perform will be logged here."
      actionLabel="Verify Certificate"
      actionTo="/verify"
    />
  );
}

/** /profile — ALL authenticated roles */
export function ProfilePage() {
  return (
    <RolePlaceholderPage
      title="User Profile"
      description="Account details, credentials, and role permissions."
      icon={User}
      emptyTitle="Account Profile"
      emptyDescription="Your account details and role permissions are managed by your system administrator."
      actionLabel="Settings"
      actionTo="/settings"
    />
  );
}

/** /settings — ALL authenticated roles */
export function SettingsPlaceholderPage() {
  return (
    <RolePlaceholderPage
      title="Application Settings"
      description="Configure preferences and system parameters."
      icon={Settings}
      emptyTitle="System Settings"
      emptyDescription="Platform parameters and security preferences for your session."
    />
  );
}
