/** A development-only shortcut for exercising the public registration UI locally. */
export const LOCAL_TEST_CODE = "000000";
export const LOCAL_TEST_COOKIE = "local_festival_test";

export function isLocalDevelopmentRequest(environment: string | undefined, host: string | null) {
  return environment === "development" &&
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/i.test(host ?? "");
}

export function isLocalTestContact(members: readonly { email: string; phone: string }[], team: string) {
  return members.length === 1 && !team.trim() &&
    members[0].email.trim().toLowerCase() === "admin@gmail.com" &&
    members[0].phone.trim() === "01999999999";
}

// A separate hash namespace means production's normal verification cannot
// accept a challenge issued for local testing, even against the same database.
export const localTestCodeHashInput = (reference: string) => `local-festival-test-code:${reference}:${LOCAL_TEST_CODE}`;
export const localTestCookieHashInput = (reference: string) => `local-festival-test-cookie:${reference}`;
