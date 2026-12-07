# Work IQ real-time transcript — setup runbook (tenant admin)

## Why this is needed
The app can already read **post-meeting** Teams transcripts with a standard Microsoft Graph token
(the “Real Teams Transcript” mode). **Live, during-the-meeting** reading relies on Microsoft
**Work IQ**, whose endpoint (`https://workiq.svc.cloud.microsoft/mcp`) rejects a normal Graph token
with:

```
401 InvalidAuthenticationToken — "Invalid audience"
```

Work IQ requires its **own** token: audience `api://workiq.svc.cloud.microsoft`, delegated scope
`WorkIQAgent.Ask`, issued for an app you register and admin-consent in your tenant. The platform's
shared Teams connector cannot mint that token, so a dedicated Entra app registration is required.
As global admin you can do all of this yourself.

## Step 1 — Register an Entra application
1. Entra admin center → **Identity → Applications → App registrations → New registration**.
2. Name: `Hirelense Work IQ`.
3. Supported account types: **Accounts in this organizational directory only** (single tenant).
4. Redirect URI (Web): the callback the platform OAuth connector will give you — use
   `https://apps.abacus.ai/oauth/callback` for the hosted connector (confirm the exact value when
   we wire the connection), and your app URL `https://<APP>.azurewebsites.net/api/auth/callback`
   if you also want direct sign-in.
5. Register, then copy the **Application (client) ID** and **Directory (tenant) ID**.

## Step 2 — Add the Work IQ API permission
1. In the app → **API permissions → Add a permission → APIs my organization uses**.
2. Search for **Work IQ** (or the resource `api://workiq.svc.cloud.microsoft`).
3. Choose **Delegated permissions** → select **`WorkIQAgent.Ask`**.
4. Also add Microsoft Graph delegated `OnlineMeetings.Read`, `OnlineMeetingTranscript.Read.All`,
   `offline_access`, `openid`, `profile` (for post-meeting + refresh tokens).
5. Click **Grant admin consent for <tenant>** and confirm.
   - If **Work IQ** does not appear in “APIs my organization uses”, the Work IQ / Copilot
     real-time preview is not yet enabled on the tenant. Enable it via your Microsoft 365 /
     Copilot admin settings (it is a preview feature and may require a Copilot license), then retry.

## Step 3 — Create a client secret
1. App → **Certificates & secrets → New client secret** → set an expiry → **Add**.
2. Copy the secret **Value** immediately (it is shown only once).

## Step 4 — Send me these three values (do NOT paste them in plain chat if avoidable)
- Application (client) ID
- Directory (tenant) ID
- Client secret value

With those I will configure a dedicated Work IQ OAuth connection and switch the app from
post-meeting replay to true live transcript streaming. I will store the secret securely (not in
chat, not in the repo).

## Known constraints
- Work IQ real-time transcript access is a **Microsoft preview** capability; availability depends
  on your tenant's Copilot/Work IQ enablement and licensing. If `WorkIQAgent.Ask` cannot be
  consented, Microsoft has not enabled it for your tenant yet and only post-meeting mode is possible.
- The token audience must be exactly `api://workiq.svc.cloud.microsoft`; a Microsoft Graph token
  (audience `00000003-0000-0000-c000-000000000000`) will always return the 401 above.
