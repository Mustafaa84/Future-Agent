// Shared name for the short-lived cookie that mirrors the owner's access token
// so server actions can verify the caller. Kept in its own module so client
// components can import it without pulling in server-only code.
export const ADMIN_TOKEN_COOKIE = 'admin_access_token'
