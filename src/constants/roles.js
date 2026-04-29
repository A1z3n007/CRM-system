export const ROLE_SCOPE_MATRIX = {
  analytics: ["admin", "gd", "rop", "accountant"],
  budget: ["admin", "gd", "rop", "accountant", "pm"],
  documents: ["admin", "gd", "rop", "accountant", "pm"],
  references: ["admin", "gd", "rop"],
  dealClose: ["admin", "gd", "rop"],
  userAdmin: ["admin"],
  companies: ["admin", "gd", "rop", "pm"],
  tasks: ["admin", "gd", "pd", "zk", "mk", "rop", "pm", "df", "gbuh", "buh"],
};

export function hasScope(roles, scope) {
  const normalized = Array.isArray(roles)
    ? roles.map((role) => String(role || "").toLowerCase())
    : [];
  const allowed = ROLE_SCOPE_MATRIX[scope] || [];
  if (allowed.length === 0) {
    return false;
  }
  return normalized.some((role) => allowed.includes(role));
}
