export type InvitationAccountState = { auth_user_id: string; status: string; expires_at: string };
export type ProfileAccountState = { id: string; is_active: boolean };

// An Auth user and its inactive profile can exist before the invitation is accepted.
// Legacy active administrators remain visible without an invitation record.
export function visibleAdministratorProfiles<T extends ProfileAccountState>(profiles: T[], invitations: InvitationAccountState[]): T[] {
  const accepted = new Set(invitations.filter((invitation) => invitation.status === "accepted").map((invitation) => invitation.auth_user_id));
  return profiles.filter((profile) => profile.is_active || accepted.has(profile.id));
}
