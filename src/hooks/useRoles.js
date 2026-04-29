import { useEffect, useMemo, useState } from "react";
import { hasScope as hasScopeForRoles } from "../constants/roles";

export const ROLE_LABELS = {
  admin: "Администратор",
  gd: "Генеральный директор",
  rop: "Руководитель отдела продаж",
  accountant: "Бухгалтер",
  pm: "Проектный менеджер",
  pd: "Помощник директора",
  zk: "Закупщик",
  mk: "Менеджер по качеству",
  om: "Офис-менеджер",
  df: "Дефектоскопист",
  gbuh: "Главный бухгалтер",
  buh: "Бухгалтер",
};

export function readRolesFromStorage() {
  try {
    const raw = localStorage.getItem("roles") || "[]";
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((role) => String(role || "").toLowerCase());
    }
  } catch (error) {
    console.warn("Не удалось прочитать роли из localStorage", error);
  }
  const fallback = localStorage.getItem("role");
  return fallback ? [String(fallback).toLowerCase()] : [];
}

export function useRoles() {
  const [roles, setRoles] = useState(() => readRolesFromStorage());

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === "roles" || event.key === "role") {
        setRoles(readRolesFromStorage());
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const flags = useMemo(() => {
    const normalized = roles.map((role) => String(role || "").toLowerCase());
    const isAdmin = normalized.includes("admin");
    const isGd = normalized.includes("gd");
    const isRop = normalized.includes("rop");
    const isAccountant = normalized.includes("accountant");
    const isPm = normalized.includes("pm");
    const isPd = normalized.includes("pd");
    const leadership = isGd || isRop;
    const hasNoRoles = normalized.length === 0;
    const canManageTasks = hasScopeForRoles(normalized, "tasks");
    const isTaskApprover = isAdmin || isGd || isPd;

    const canViewAnalytics =
      hasNoRoles || hasScopeForRoles(normalized, "analytics");
    const canManageBudget = hasScopeForRoles(normalized, "budget");
    const canManageDocuments = hasScopeForRoles(normalized, "documents");
    const canForceApprove = hasScopeForRoles(normalized, "dealClose");
    const canCloseDeal = canForceApprove;
    const canAccessUserAdmin = hasScopeForRoles(normalized, "userAdmin");
    const canEditReferences = hasScopeForRoles(normalized, "references");
    const canImportData = canViewAnalytics || canEditReferences;

    return {
      roles: normalized,
      rawRoles: roles,
      isAdmin,
      isGd,
      isRop,
      isAccountant,
      isPm,
      isPd,
      leadership,
      hasNoRoles,
      canManageTasks,
      isTaskApprover,
      canViewAnalytics,
      canManageBudget,
      canManageDocuments,
      canForceApprove,
      canCloseDeal,
      canAccessUserAdmin,
      canEditReferences,
      canImportData,
    };
  }, [roles]);

  return flags;
}


