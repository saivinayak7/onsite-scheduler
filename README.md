# Onsite Scheduler

A Next.js application for creating Google Calendar events with a simple UI form. This app uses Google OAuth for authentication and Google Calendar API to create events.

## Features

- Google OAuth authentication
- Create calendar events with:
  - Event title
  - Start and end date/time
  - Time zone (default: America/Los_Angeles)
  - Attendees (comma-separated emails)
  - Optional room email
- Returns event HTML link after creation
- OAuth tokens stored in local `token.json` file

## Prerequisites

- Node.js 18+ installed
- A Google Cloud Console account
- npm or yarn package manager

## Google Cloud Console Setup

Follow these exact steps to set up Google OAuth and Calendar API:

### 1. Create a Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Click on the project dropdown at the top of the page
3. Click "New Project"
4. Enter a project name (e.g., "Onsite Scheduler")
5. Click "Create"

### 2. Enable Google Calendar API

1. In the Google Cloud Console, make sure your project is selected
2. Go to "APIs & Services" > "Library" (or navigate to https://console.cloud.google.com/apis/library)
3. Search for "Google Calendar API"
4. Click on "Google Calendar API"
5. Click "Enable"

### 3. Configure OAuth Consent Screen

1. Go to "APIs & Services" > "OAuth consent screen" (or navigate to https://console.cloud.google.com/apis/credentials/consent)
2. Select "External" user type
3. Click "Create"
4. Fill in the required fields:
   - App name: `Onsite Scheduler`
   - User support email: Your email
   - Developer contact information: Your email
5. Click "Save and Continue"
6. On the "Scopes" page, click "Add or Remove Scopes"
7. Add the following scopes:
   - `openid`
   - `email`
   - `profile`
   - `https://www.googleapis.com/auth/calendar`
8. Click "Update" then "Save and Continue"
9. On the "Test users" page, click "Add Users"
10. Add your Gmail address as a test user
11. Click "Save and Continue"
12. Review the summary and click "Back to Dashboard"

### 4. Create OAuth 2.0 Client ID

1. Go to "APIs & Services" > "Credentials" (or navigate to https://console.cloud.google.com/apis/credentials)
2. Click "Create Credentials" at the top
3. Select "OAuth client ID"
4. Choose "Web application" as the application type
5. Enter a name (e.g., "Onsite Scheduler Web Client")
6. Under "Authorized JavaScript origins", click "Add URI" and enter:
   ```
   http://localhost:3000
   ```
7. Under "Authorized redirect URIs", click "Add URI" and enter:
   ```
   http://localhost:3000/api/auth/callback/google
   ```
8. Click "Create"
9. A dialog will appear with your Client ID and Client Secret
10. **Copy both values** - you'll need them for the `.env` file

## Local Setup

### 1. Clone or Download the Project

```bash
cd onsite_scheduler
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Create Environment Variables

1. Copy the `.env.example` file to `.env.local`:

```bash
cp .env.example .env.local
```

2. Edit `.env.local` and fill in your values:

```env
# Generate a secret with: openssl rand -base64 32
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=your-generated-secret-here

# From Google Cloud Console OAuth Client
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
```

To generate `NEXTAUTH_SECRET`, run:
```bash
openssl rand -base64 32
```

### 4. Run the Development Server

```bash
npm run dev
```

The application will be available at [http://localhost:3000](http://localhost:3000)

## Docker Deployment

This application is containerized and ready for production deployment on Google Cloud Platform.

### Quick Start with Docker

1. **Create environment file:**
   ```bash
   cp env.example .env
   # Edit .env with your credentials
   ```

2. **Build and run with Docker Compose:**
   ```bash
   docker-compose up -d
   ```

3. **Or use the build script:**
   ```bash
   ./docker-build.sh
   ```

4. **Access the application:**
   Open [http://localhost:3000](http://localhost:3000)

### Production Deployment

For detailed instructions on deploying to Google Cloud (Cloud Run, GKE, or Compute Engine), see **[DEPLOYMENT.md](./DEPLOYMENT.md)**.

Quick deploy to Cloud Run:
```bash
# Set your project
gcloud config set project YOUR_PROJECT_ID

# Build and deploy
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/onsite-scheduler
gcloud run deploy onsite-scheduler \
  --image gcr.io/YOUR_PROJECT_ID/onsite-scheduler \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated
```

## Usage

1. Open [http://localhost:3000](http://localhost:3000) in your browser
2. Click "Sign in with Google"
3. Authorize the application with your Google account
4. Fill in the event form:
   - **Event Title**: Name of the event
   - **Start Date & Time**: When the event starts
   - **End Date & Time**: When the event ends
   - **Time Zone**: Default is America/Los_Angeles (Pacific)
   - **Attendees**: Comma-separated email addresses (optional)
   - **Room Email**: Conference room email address (optional)
5. Click "Create Event"
6. Upon success, you'll receive a link to view the event in Google Calendar

## Project Structure

```
onsite_scheduler/
├── app/
│   ├── api/
│   │   ├── auth/
│   │   │   └── [...nextauth]/
│   │   │       └── route.ts          # NextAuth.js API route
│   │   └── calendar/
│   │       └── create/
│   │           └── route.ts          # Calendar event creation API
│   ├── layout.tsx                    # Root layout with providers
│   ├── page.tsx                      # Main page with auth and form
│   ├── providers.tsx                 # SessionProvider wrapper
│   └── globals.css                   # Global styles
├── components/
│   └── EventForm.tsx                 # Calendar event form component
├── lib/
│   ├── auth.ts                       # NextAuth configuration
│   ├── googleCalendar.ts            # Google Calendar API utilities
│   └── tokenStorage.ts              # Token storage utilities
├── types/
│   └── next-auth.d.ts               # NextAuth type definitions
├── .env.example                      # Environment variables template
├── .gitignore
├── package.json
├── tsconfig.json
├── tailwind.config.ts
├── postcss.config.mjs
├── next.config.ts
└── README.md
```

## How It Works

1. **Authentication**: Uses NextAuth.js with Google OAuth provider
2. **Token Storage**: OAuth tokens are saved to `token.json` in the project root
3. **Calendar API**: Uses Google Calendar API v3 to create events
4. **API Routes**:
   - `/api/auth/[...nextauth]` - Handles OAuth flow
   - `/api/calendar/create` - Creates calendar events

## Migrating to a Work Google Account

If you need to switch from a personal Google account to a work account (or vice versa), follow these exact steps:

### Step 1: Clear Local Authentication State

1. **Stop the development server** if it's running (Ctrl+C)

2. **Delete the token file**:
   ```bash
   rm token.json
   ```

3. **Clear browser session** (Choose one):
   - **Option A**: Use an Incognito/Private browsing window for the new account
   - **Option B**: Revoke access at https://myaccount.google.com/permissions and find "Onsite Scheduler", then remove it
   - **Option C**: Clear browser cookies for localhost:3000

### Step 2: Create New Google Cloud Project with Work Account

1. **Sign in to Google Cloud Console** with your **work Google account**:
   - Go to https://console.cloud.google.com/
   - Make sure you're signed in with your work account (check profile icon in top right)

2. **Create a new project**:
   - Click the project dropdown at the top
   - Click **"NEW PROJECT"**
   - Name: `Onsite Scheduler Work` (or any name)
   - For work accounts, you may need to select your organization
   - Click **"CREATE"**
   - Wait for the project to be created, then select it from the dropdown

3. **Enable Google Calendar API**:
   - Go to: https://console.cloud.google.com/apis/library
   - Search for "Google Calendar API"
   - Click on it → Click **"ENABLE"**

4. **Configure OAuth Consent Screen**:

   **For New Interface (Google Auth Platform)**:
   - Go to Menu → **Google Auth platform** → **Branding**
   - Fill in:
     - App name: `Onsite Scheduler`
     - User support email: Your work email
     - Developer contact: Your work email
   - Go to **Audience** tab (left sidebar)
   - Add your work email as a test user if needed
   - Go to **Data access** tab (left sidebar)
   - Click **"ADD OR REMOVE SCOPES"**
   - Find and select: `https://www.googleapis.com/auth/calendar`
   - Or manually add it in the "Manually add scopes" section
   - Click **"UPDATE"**

   **For Old Interface (OAuth consent screen)**:
   - Go to: https://console.cloud.google.com/apis/credentials/consent
   - Select **"Internal"** (if using Google Workspace) or **"External"**
   - Fill in app information
   - On Scopes page: Add `https://www.googleapis.com/auth/calendar`
   - Add test users: Add your work email address
   - Save and continue

5. **Create OAuth 2.0 Credentials**:
   - Go to: https://console.cloud.google.com/apis/credentials
   - Click **"+ CREATE CREDENTIALS"** → **"OAuth client ID"**
   - Application type: **"Web application"**
   - Name: `Onsite Scheduler Work Client`
   - **Authorized JavaScript origins**:
     - Click **"+ ADD URI"**
     - Enter: `http://localhost:3000`
   - **Authorized redirect URIs**:
     - Click **"+ ADD URI"**
     - Enter: `http://localhost:3000/api/auth/callback/google`
   - Click **"CREATE"**
   - **COPY the Client ID and Client Secret** (you'll need these next)

### Step 3: Update Local Environment Variables

1. **Edit `.env.local` file** in the project root:
   ```bash
   # Open in your editor
   nano .env.local
   # or
   code .env.local
   ```

2. **Replace the values**:
   ```env
   NEXTAUTH_URL=http://localhost:3000
   NEXTAUTH_SECRET=your-existing-secret-or-generate-new-one

   # Replace with NEW credentials from Step 2
   GOOGLE_CLIENT_ID=your-new-work-client-id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your-new-work-client-secret
   ```

3. **Save the file**

### Step 4: Restart and Test

1. **Start the development server**:
   ```bash
   npm run dev
   ```

2. **Open browser**:
   - Go to: http://localhost:3000
   - Or use Incognito/Private window: http://localhost:3000

3. **Sign in with work account**:
   - Click "Sign in with Google"
   - Select or sign in with your **work Google account**
   - Review permissions - make sure you see Calendar access
   - Click **"Continue"** or **"Allow"**

4. **Test creating an event**:
   - Fill in the form
   - Click "Create Event"
   - You should see "Event created successfully!" with a link

### Step 5: Verify

Check that the event appears in your work Google Calendar:
- Open https://calendar.google.com with your work account
- Look for the event you just created

### Common Issues When Migrating

**"Wrong account keeps appearing"**
- Clear browser cookies or use Incognito mode
- Go to https://accounts.google.com and sign out of all accounts, then sign back in with work account

**"Insufficient Permission" error**
- Make sure you added the Calendar scope in Google Cloud Console Data access
- Delete `token.json` and sign in again

**"Access blocked: This app's request is invalid"**
- Check that redirect URI is exactly: `http://localhost:3000/api/auth/callback/google`
- Make sure you're using credentials from the correct project

**"This app isn't verified"**
- This is normal for development. Click "Advanced" → "Go to Onsite Scheduler (unsafe)"
- For Internal (Workspace) apps, ask your admin to approve if needed

## Important Notes

- This is a **prototype** application that stores tokens in a local `token.json` file
- For production use, implement proper token storage (database, encrypted storage, etc.)
- The `token.json` file is added to `.gitignore` to prevent committing sensitive data
- Make sure to add test users in the OAuth consent screen while the app is in testing mode
- **For work accounts**: If using Google Workspace, consider using "Internal" user type for easier deployment

## Troubleshooting

### "Error 403: access_denied"
- Make sure you've added your Google account as a test user in the OAuth consent screen

### "Calendar API has not been used in project"
- Ensure you've enabled the Google Calendar API in your Google Cloud project

### "redirect_uri_mismatch"
- Verify that `http://localhost:3000/api/auth/callback/google` is added to "Authorized redirect URIs" in your OAuth client

### "Missing environment variables"
- Check that all values in `.env.local` are filled in correctly
- Restart the dev server after updating environment variables

## License

MIT
