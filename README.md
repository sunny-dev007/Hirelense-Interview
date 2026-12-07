# Hirelense — AI Interview Evaluator

An HR-only tool that reads a Microsoft Teams interview transcript and evaluates the candidate's
answers in real time (scores, strengths/gaps, recommendation) and suggests cross-questions for
the interviewer. The candidate never sees the AI evaluation.

Modes:
- **Demo mode** — built-in mock transcript, no external setup.
- **Real Teams Transcript mode** — pulls a real recorded Teams meeting transcript via Microsoft
  Graph and evaluates the genuine conversation.

Built with Next.js 16 (App Router), Prisma + PostgreSQL, NextAuth, and the Abacus.AI LLM API.

---

## Local development

```bash
yarn install
cp .env.example .env          # then fill in the values
yarn prisma generate
yarn prisma db push           # creates the schema in your database
yarn dev                      # http://localhost:3000
```

### Required environment variables
See `.env.example`. At minimum you need `DATABASE_URL`, `NEXTAUTH_SECRET` (= `AUTH_SECRET`),
`NEXTAUTH_URL`, and `ABACUSAI_API_KEY`.

---

## Deploy to Azure

The app ships with a `Dockerfile` and a GitHub Actions workflow
(`.github/workflows/azure-webapp.yml`) that builds the container and deploys it to an
**Azure Web App for Containers**.

### 1. Create the Azure resources (one-time)
Run these with the Azure CLI (`az login` first). Replace the placeholder names.

```bash
# Variables
RG=hirelense-rg
LOC=centralindia
PLAN=hirelense-plan
APP=hirelense-interview           # must be globally unique -> becomes https://<APP>.azurewebsites.net
PG=hirelense-pg-$RANDOM           # must be globally unique
PGUSER=hireadmin
PGPASS='<choose-a-strong-password>'

# Resource group
az group create -n $RG -l $LOC

# PostgreSQL Flexible Server + database
az postgres flexible-server create -g $RG -n $PG -l $LOC \
  --admin-user $PGUSER --admin-password "$PGPASS" \
  --tier Burstable --sku-name Standard_B1ms --storage-size 32 --version 16 \
  --public-access 0.0.0.0
az postgres flexible-server db create -g $RG -s $PG -d hirelense

# App Service plan (Linux) + Web App for Containers
az appservice plan create -g $RG -n $PLAN --is-linux --sku B1
az webapp create -g $RG -p $PLAN -n $APP \
  --deployment-container-image-name ghcr.io/sunny-dev007/hirelense-interview:latest
```

### 2. Configure App Settings (environment variables)
```bash
DATABASE_URL="postgresql://$PGUSER:$PGPASS@$PG.postgres.database.azure.com:5432/hirelense?sslmode=require"
SECRET=$(openssl rand -base64 32)

az webapp config appsettings set -g $RG -n $APP --settings \
  DATABASE_URL="$DATABASE_URL" \
  NEXTAUTH_SECRET="$SECRET" \
  AUTH_SECRET="$SECRET" \
  NEXTAUTH_URL="https://$APP.azurewebsites.net" \
  ABACUSAI_API_KEY="<your-abacusai-api-key>" \
  WEBSITES_PORT=3000
```

### 3. Wire up automatic deploys
1. In the Azure Portal open the Web App → **Get publish profile** (downloads an XML file).
2. In GitHub: **Settings → Secrets and variables → Actions**
   - Secret `AZURE_WEBAPP_PUBLISH_PROFILE` = the full contents of that XML file.
   - Variable `AZURE_WEBAPP_NAME` = your `$APP` name.
3. Push to `main` (or run the workflow manually). The action builds the image, pushes it to
   GitHub Container Registry, and deploys it to the Web App.
   - Make the GHCR package accessible to the Web App, or configure the Web App to pull from GHCR
     with a token. The simplest alternative is to push to **Azure Container Registry (ACR)** and
     set the Web App to use it — see the ACR note below.

### Alternative: Azure Container Registry (ACR)
```bash
ACR=hirelenseacr$RANDOM
az acr create -g $RG -n $ACR --sku Basic --admin-enabled true
# then push the image to $ACR.azurecr.io/hirelense-interview and point the Web App at it:
az webapp config container set -g $RG -n $APP \
  --container-image-name $ACR.azurecr.io/hirelense-interview:latest \
  --container-registry-url https://$ACR.azurecr.io
```

---

## Microsoft Teams / Work IQ real-time

See `WORKIQ_SETUP.md` for the exact Entra ID app-registration steps required to enable
live (during-the-meeting) transcript reading. Post-meeting Real Transcript mode works with a
standard Teams/Graph token placed in the file named by `TEAMS_ACCESS_TOKEN_FILE`.
