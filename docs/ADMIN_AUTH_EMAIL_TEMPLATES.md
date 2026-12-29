# Administrator Auth email templates

The website sends administrator invitations with Supabase Auth. Configure
**Authentication → Emails → SMTP Settings** first. In **Emails → Templates**,
set the following four templates. The invitation action passes the exact
`/auth/confirm` website redirect and stores the invitation ID and random nonce
in Auth email metadata. Do not replace `{{ .RedirectTo }}` with a Preview URL.

For the official production site, set Supabase Authentication → URL Configuration
**Site URL** to `https://www.drmcsc.org` and add
`https://www.drmcsc.org/auth/confirm` and
`https://www.drmcsc.org/auth/reset-password` as production Redirect URLs. Keep
the corresponding `https://drmcsc.org` callback URLs allowed during migration
for links already emailed to administrators. The
website passes `/auth/confirm` for new and renewed invitations and
`/auth/reset-password` for reset requests. The recovery template below uses
`{{ .SiteURL }}/auth/confirm`, so the Site URL must also be correct. Keep
localhost or intentionally accessible staging callbacks separately if tested;
do not paste a protected Vercel Preview URL into production templates.

These templates are for **Invite user**, **Confirm sign up** (an unconfirmed Auth
user receiving a renewed invitation), **Magic link or OTP** (a confirmed Auth
user receiving a renewed invitation), and **Reset password**. Save them in
the matching Supabase dashboard sections. Subject lines are listed separately.
Supabase applies its configured SMTP provider to all four.

The role text is supplied by the website through `{{ .Data.intended_role }}`
and `{{ .Data.role_access }}`. With the role transition migrations applied,
these display **Editor**, **Executive admin**, or **Super admin** according to
the role selected by the inviter. Existing pending invitations are superseded
by the transition and must be resent; editing a template does not update an
email that has already been sent.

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
`type=magiclink`. Use this password sentence for both new and existing Auth
users: “If you have not set a password yet, you will choose one after opening
the link. Otherwise your existing password stays the same.”

## Confirm sign up

Supabase sends this template when a previously invited Auth user is still
unconfirmed and an authorized administrator resends the invitation with
`signInWithOtp`. This is **not** the Magic link template. Without the invitation
ID and nonce in this template, the website rejects the new link even though
Supabase sent a fresh OTP.

Subject: `Complete your DRMC Science Club administrator invitation`

Paste this entire body into the **Confirm sign up** email template:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Complete your administrator invitation</title>
</head>
<body style="margin:0;padding:0;background-color:#edf3f7;font-family:Arial,Helvetica,sans-serif;color:#172b42;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">
    A new DRMC Science Club administrator invitation is ready for you.
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#edf3f7;">
    <tr>
      <td align="center" style="padding:36px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border:1px solid #dce5ed;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:30px 28px;background-color:#0b192c;border-bottom:4px solid #16a394;">
              <p style="margin:0;color:#ffffff;font-size:22px;font-weight:bold;">DRMC Science Club</p>
              <p style="margin:10px 0 0;color:#7fe0d3;font-size:11px;letter-spacing:2px;">EXPLORE · EXPERIMENT · EXCEL</p>
            </td>
          </tr>

          <tr>
            <td style="padding:32px 28px;">
              <h1 style="margin:0 0 18px;font-size:26px;line-height:1.3;color:#0b192c;">Complete your administrator invitation</h1>
              <p style="margin:0 0 14px;font-size:16px;line-height:1.7;">
                {{ .Data.inviter_name }} invited you to help manage the DRMC Science Club website as
                <strong>{{ .Data.intended_role }}</strong>.
              </p>
              <p style="margin:0 0 26px;font-size:14px;line-height:1.7;color:#526378;">
                This role lets you {{ .Data.role_access }}. Open the new invitation below to continue.
              </p>

              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" bgcolor="#0b7269" style="border-radius:8px;">
                    <a href="{{ .RedirectTo }}?invitation={{ .Data.invitation_id }}&amp;nonce={{ .Data.invitation_nonce }}&amp;token_hash={{ .TokenHash }}&amp;type=signup"
                       style="display:inline-block;padding:16px 28px;border:1px solid #0b7269;border-radius:8px;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none;">
                      Accept invitation
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:24px 0 0;font-size:13px;line-height:1.7;color:#526378;">
                This link expires {{ .Data.expires_label }}. You will choose your password on our website after opening it.
              </p>
              <p style="margin:12px 0 0;font-size:13px;line-height:1.7;color:#526378;">
                This invitation is personal to you. Please do not forward it.
              </p>

              <hr style="margin:26px 0;border:0;border-top:1px solid #e2e8f0;">
              <p style="margin:0 0 10px;font-size:13px;line-height:1.7;color:#526378;">
                Button not working? Copy and paste this link into your browser:
              </p>
              <p style="margin:0;font-size:12px;line-height:1.8;word-break:break-all;overflow-wrap:anywhere;">
                <a href="{{ .RedirectTo }}?invitation={{ .Data.invitation_id }}&amp;nonce={{ .Data.invitation_nonce }}&amp;token_hash={{ .TokenHash }}&amp;type=signup" style="color:#0b7269;text-decoration:underline;">
                  {{ .RedirectTo }}?invitation={{ .Data.invitation_id }}&amp;nonce={{ .Data.invitation_nonce }}&amp;token_hash={{ .TokenHash }}&amp;type=signup
                </a>
              </p>
              <p style="margin:24px 0 0;font-size:13px;line-height:1.7;color:#526378;">
                If you were not expecting this invitation, you can safely ignore it. If this link expires,
                ask an administrator with invitation access to send a new one.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:22px 28px;background-color:#f5f8fb;border-top:1px solid #e2e8f0;">
              <p style="margin:0;font-size:13px;font-weight:bold;color:#172b42;">Dhaka Residential Model College</p>
              <p style="margin:7px 0 0;font-size:12px;line-height:1.7;color:#526378;">
                Mohammadpur, Dhaka 1207, Bangladesh
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
```

A resent invitation creates a new website invitation ID, nonce and expiry;
old links are marked **superseded** and rejected.
Apply `202612140026_admin_invitation_superseded.sql` after
`202612140025_guard_pending_admin_invites.sql` before using Resend invitation.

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
