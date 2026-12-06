/** Only local admin paths may be used as post-login destinations. */
export function safeAdminReturnPath(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.includes("//") ||
      /[\\\u0000-\u001f\u007f]/.test(value) || /%2f|%5c/i.test(value)) {
    return "/admin";
  }

  try {
    const parsed = new URL(value, "https://admin-return.invalid");
    if (parsed.origin !== "https://admin-return.invalid" ||
        (parsed.pathname !== "/admin" && !parsed.pathname.startsWith("/admin/")) ||
        parsed.pathname === "/admin/login" || parsed.pathname.startsWith("/admin/login/")) {
      return "/admin";
    }
    return parsed.pathname + parsed.search;
  } catch {
    return "/admin";
  }
}
