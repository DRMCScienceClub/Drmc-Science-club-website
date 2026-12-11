# Administrator Auth email templates

The website sends administrator invitations with Supabase Auth. Configure
**Authentication → Emails → SMTP Settings** first. In **Emails → Templates**,
set the following three templates. The invitation action passes the exact
`/auth/confirm` website redirect and stores the invitation ID and random nonce
in Auth email metadata. Do not replace `{{ .RedirectTo }}` with a Preview URL.

These templates are for **Invite user**, **Magic link or OTP** (existing Auth
users invited as website administrators), and **Reset password**. Save them in
the matching Supabase dashboard sections. Subject lines are listed separately.
Supabase applies its configured SMTP provider to all three.

## Invite user

Subject: `You're invited to administer the DRMC Science Club website`

```html
<div style="margin:0;padding:28px 14px;background:#eaf3f8;font-family:Arial,sans-serif;color:#12263b">
  <div style="max-width:560px;margin:auto;padding:30px;background:#ffffff;border:1px solid #c7dce7;border-radius:16px">
    <p style="margin:0;color:#087f93;font-size:12px;font-weight:700;letter-spacing:2px">DRMC SCIENCE CLUB</p>
    <h1 style="margin:18px 0;font-size:25px;line-height:1.3">You're invited to help manage the website</h1>
    <p style="line-height:1.6">{{ .Data.inviter_name }} invited you to join the DRMC Science Club website as <strong>{{ .Data.intended_role }}</strong>.</p>
    <p style="line-height:1.6">This role lets you {{ .Data.role_access }}.</p>
    <p style="margin:28px 0"><a href="{{ .RedirectTo }}?invitation={{ .Data.invitation_id }}&amp;nonce={{ .Data.invitation_nonce }}&amp;token_hash={{ .TokenHash }}&amp;type=invite" style="display:inline-block;padding:14px 20px;border-radius:9px;background:#087f93;color:#ffffff;font-weight:700;text-decoration:none">Accept invitation</a></p>
    <p style="font-size:14px;line-height:1.6">This link expires {{ .Data.expires_label }}. You'll set your own password on our website.</p>
    <p style="font-size:12px;line-height:1.6;overflow-wrap:anywhere">If the button does not work, copy this link:<br><a href="{{ .RedirectTo }}?invitation={{ .Data.invitation_id }}&amp;nonce={{ .Data.invitation_nonce }}&amp;token_hash={{ .TokenHash }}&amp;type=invite">{{ .RedirectTo }}?invitation={{ .Data.invitation_id }}&amp;nonce={{ .Data.invitation_nonce }}&amp;token_hash={{ .TokenHash }}&amp;type=invite</a></p>
    <p style="margin-top:24px;padding-top:16px;border-top:1px solid #dce8ee;font-size:13px">If you were not expecting this invitation, you can ignore this email.</p>
  </div>
</div>
```

## Magic link or OTP

Supabase sends this variant when the invited person already has a Supabase Auth
account. Their existing password is preserved. This template should only be
used for this purpose if no other Auth magic-link flow shares the project.

Subject: `Accept your DRMC Science Club administrator invitation`

Use the same HTML as above, but replace both `type=invite` occurrences with
`type=magiclink`, and change “You'll set your own password” to “Your existing
password will stay the same.”

## Reset password

Subject: `Reset your DRMC Science Club administrator password`

```html
<div style="margin:0;padding:28px 14px;background:#eaf3f8;font-family:Arial,sans-serif;color:#12263b">
  <div style="max-width:560px;margin:auto;padding:30px;background:#ffffff;border:1px solid #c7dce7;border-radius:16px">
    <p style="margin:0;color:#087f93;font-size:12px;font-weight:700;letter-spacing:2px">DRMC SCIENCE CLUB</p>
    <h1 style="margin:18px 0;font-size:25px;line-height:1.3">Reset your password</h1>
    <p style="line-height:1.6">Use this one-time link to choose a new password for your website administrator account.</p>
    <p style="margin:28px 0"><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&amp;type=recovery" style="display:inline-block;padding:14px 20px;border-radius:9px;background:#087f93;color:#ffffff;font-weight:700;text-decoration:none">Reset password</a></p>
    <p style="font-size:12px;line-height:1.6;overflow-wrap:anywhere">If the button does not work, copy this link:<br><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&amp;type=recovery">{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&amp;type=recovery</a></p>
    <p style="margin-top:24px;padding-top:16px;border-top:1px solid #dce8ee;font-size:13px">If you did not request a password reset, ignore this email. This link does not grant an administrator role.</p>
  </div>
</div>
```

Set **Authentication → URL Configuration → Site URL** to the public production
origin. Allowlist production `/auth/confirm` and `/auth/reset-password`; add
explicit local or staging URLs only when testing those environments. Set Email
OTP Expiration to at least 3600 seconds for the website's 60-minute invite
window. Invite links sent with the previous Gmail-based flow need to be resent.
