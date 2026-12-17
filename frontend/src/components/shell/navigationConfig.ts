import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Users,
  FolderOpen,
  ShieldCheck,
  FilePlus,
  FileX,
  History,
  User,
  Settings,
  Plus,
} from "lucide-react";
import type { UserRole } from "@/types";

export interface NavItemConfig {
  label: string;
  to: string;
  icon: LucideIcon;
  badge?: string;
}

export interface NavSectionConfig {
  sectionLabel?: string;
  items: NavItemConfig[];
}

export interface RoleQuickAction {
  label: string;
  to: string;
  icon: LucideIcon;
  description: string;
}

export interface RoleNavigationConfig {
  role: UserRole;
  sections: NavSectionConfig[];
  bottomItems: NavItemConfig[];
  quickAction: RoleQuickAction;
}

export const ROLE_NAVIGATION: Record<UserRole, RoleNavigationConfig> = {
  ADMIN: {
    role: "ADMIN",
    quickAction: {
      label: "Add Issuer",
      to: "/admin/issuers",
      icon: Plus,
      description: "Register a new certified institution or signing authority",
    },
    sections: [
      {
        sectionLabel: "MAIN",
        items: [
          { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
          { label: "Issuers", to: "/admin/issuers", icon: Users },
          { label: "Certificates", to: "/admin/certificates", icon: FolderOpen },
          { label: "Verify Certificate", to: "/verify", icon: ShieldCheck },
        ],
      },
    ],
    bottomItems: [
      { label: "Profile", to: "/profile", icon: User },
      { label: "Settings", to: "/settings", icon: Settings },
    ],
  },
  ISSUER: {
    role: "ISSUER",
    quickAction: {
      label: "Register Certificate",
      to: "/issuer/register",
      icon: Plus,
      description: "Anchor a new cryptographic certificate on-chain",
    },
    sections: [
      {
        sectionLabel: "MAIN",
        items: [
          { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
          { label: "Register Certificate", to: "/issuer/register", icon: FilePlus },
          { label: "My Certificates", to: "/issuer/certificates", icon: FolderOpen },
          { label: "Revocations", to: "/issuer/revocations", icon: FileX },
        ],
      },
    ],
    bottomItems: [
      { label: "Profile", to: "/profile", icon: User },
      { label: "Settings", to: "/settings", icon: Settings },
    ],
  },
  VERIFIER: {
    role: "VERIFIER",
    quickAction: {
      label: "New Verification",
      to: "/verify",
      icon: Plus,
      description: "Cryptographically verify certificate authenticity",
    },
    sections: [
      {
        sectionLabel: "MAIN",
        items: [
          { label: "Dashboard", to: "/dashboard", icon: LayoutDashboard },
          { label: "Verify Certificate", to: "/verify", icon: ShieldCheck },
          { label: "Verification History", to: "/verifier/history", icon: History },
        ],
      },
    ],
    bottomItems: [
      { label: "Profile", to: "/profile", icon: User },
      { label: "Settings", to: "/settings", icon: Settings },
    ],
  },
};
