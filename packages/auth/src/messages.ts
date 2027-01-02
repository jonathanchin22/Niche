/** Supabase's sign-in errors, said the way a person would. */
const SAID: [RegExp, string][] = [
  [/invalid login credentials/i, "That email and password don’t match. Try again, or reset your password."],
  [/email not confirmed/i, "Check your email for the link we sent, then sign in."],
  [/already registered|already been registered/i, "There’s already an account with that email. Sign in instead."],
  [/database error saving new user|profiles_username_key|duplicate key/i, "That username is taken. Try another one."],
  [/username must be/i, "Usernames are 2 to 30 letters, numbers, dots or underscores."],
  [/password should be|weak.?password|at least \d+ characters/i, "Pick a longer password, at least 8 characters."],
  [/pwned|known to be weak|leaked/i, "That password has turned up in a leak somewhere. Pick a different one."],
  [/same_password|different from the old/i, "That’s your current password. Pick a new one."],
  [/invalid.*email|email.*invalid/i, "That email doesn’t look right."],
  [/rate limit|too many|only request this after/i, "That’s a lot of tries. Wait a minute, then try again."],
  [/failed to fetch|network|load failed/i, "You seem to be offline. Check your connection and try again."],
]

export function authMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : ""
  return SAID.find(([pattern]) => pattern.test(raw))?.[1] ?? "Something went wrong. Try again in a moment."
}
