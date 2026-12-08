// The admin area is for one account only.
//
// Being signed in is not enough: the project accepts public email signups, so
// any account created that way would otherwise reach /admin and, through the
// browser's own database client, the data behind it. The owner's account is
// identified by its user id rather than by email, because an email address can
// be re-registered while a user id cannot.
//
// NEXT_PUBLIC_ADMIN_USER_ID can point this at another account without a code
// change; it is not a secret and it is not a credential.
export const ADMIN_USER_ID =
  process.env.NEXT_PUBLIC_ADMIN_USER_ID || 'c2382066-5d90-465d-81cd-ae20471db311'

export function isAdminUser(user: { id?: string | null } | null | undefined): boolean {
  return Boolean(user && user.id === ADMIN_USER_ID)
}
