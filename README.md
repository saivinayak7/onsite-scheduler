# Onsite Scheduler

A production-ready Next.js application for importing schedules from Google Docs and creating calendar events with automatic room booking and Google Meet links.

## 🚀 Features

- **📄 Google Docs Integration**: Import schedules directly from Google Docs tables
- **📅 Batch Calendar Creation**: Create multiple calendar events with one click
- **🏢 Room Management**: Search and book conference rooms automatically
- **🎥 Google Meet**: Automatic Meet link generation (shared across all events)
- **🔄 Session-Based Auth**: Secure, stateless authentication for Cloud Run
- **🐳 Docker Ready**: Fully containerized for easy deployment
- **☁️ Cloud Native**: Optimized for Google Cloud Run deployment

## 📋 Table of Contents

- [Quick Start](#quick-start)
- [Development](#development)
- [Docker Deployment](#docker-deployment)
- [Production Deployment](#production-deployment)
- [Configuration](#configuration)
- [Documentation](#documentation)
- [Architecture](#architecture)

## 🎯 Quick Start

### Prerequisites

- Node.js 20+
- Google Cloud account
- Google Workspace account (for room booking)

### 1. Clone the Repository

```bash
git clone <your-repo-url>
cd onsite-scheduler
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Set Up Google OAuth

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing
3. Enable APIs:
   - Google Calendar API
   - Google Docs API
   - Google Drive API
   - Admin SDK API
4. Create OAuth 2.0 credentials (Web application)
5. Add authorized redirect URI:
   - `http://localhost:3000/api/auth/callback/google`

### 4. Configure Environment Variables

```bash
cp env.example .env.local
```

Edit `.env.local`:

```env
NEXTAUTH_SECRET=<generate-with-openssl-rand-base64-32>
NEXTAUTH_URL=http://localhost:3000

GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret

NODE_ENV=development
```

### 5. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## 💻 Development

### Project Structure

```
onsite-scheduler/
├── app/                    # Next.js 15 app directory
│   ├── api/               # API routes
│   │   ├── auth/         # NextAuth.js endpoints
│   │   ├── calendar/     # Calendar operations
│   │   ├── docs/         # Document import
│   │   └── rooms/        # Room search
│   ├── layout.tsx        # Root layout
│   └── page.tsx          # Main page
├── components/            # React components
├── lib/                   # Core business logic
│   ├── auth.ts           # NextAuth configuration
│   ├── googleCalendar.ts # Calendar API client
│   ├── googleDocs.ts     # Docs API client
│   ├── googleDirectory.ts# Directory API client
│   ├── batchCalendar.ts  # Batch event creation
│   ├── docParser.ts      # Document parsing
│   └── tokenStorage.ts   # Token management
├── types/                 # TypeScript definitions
├── public/                # Static assets
├── Dockerfile             # Production container
├── docker-compose.yml     # Local Docker setup
├── Makefile              # Deployment automation
└── project.toml          # Apps Platform config
```

### Available Scripts

```bash
npm run dev      # Start development server
npm run build    # Build for production
npm run start    # Start production server
npm run lint     # Run ESLint
```

### Development Workflow

1. Make changes to code
2. Test locally with `npm run dev`
3. Build to verify: `npm run build`
4. Test Docker build: `make build && make run`
5. Deploy: `make deploy`

## 🐳 Docker Deployment

### Local Docker Testing

```bash
# Build image
docker build -t onsite-scheduler:latest .

# Run container
docker run -d \
  --name onsite-scheduler \
  -p 3001:3000 \
  --env-file .env \
  onsite-scheduler:latest

# View logs
docker logs -f onsite-scheduler

# Stop container
docker stop onsite-scheduler
```

### Using Docker Compose

```bash
# Start services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Using the Build Script

```bash
# Build and run
./docker-build.sh

# Just build
./docker-build.sh build

# View logs
./docker-build.sh logs

# Stop
./docker-build.sh stop
```

## ☁️ Production Deployment

### Deploy to Google Cloud Run

**Prerequisites:**
- Google Cloud SDK installed
- Authenticated: `gcloud auth login`
- Project configured: `gcloud config set project YOUR_PROJECT_ID`

**Quick Deploy:**

```bash
make deploy
```

This will:
1. Build the Docker image on Cloud Build
2. Deploy to Cloud Run
3. Configure environment variables
4. Set up health checks

**Manual Deploy:**

```bash
# Build and push
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/onsite-scheduler

# Deploy
gcloud run deploy onsite-scheduler \
  --image gcr.io/YOUR_PROJECT_ID/onsite-scheduler \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --memory 512Mi \
  --cpu 1
```

### Environment Variables for Production

Set these in Cloud Run:

```bash
gcloud run services update onsite-scheduler \
  --region us-central1 \
  --update-env-vars "NEXTAUTH_URL=https://your-domain.com,NEXTAUTH_SECRET=your-secret,GOOGLE_CLIENT_ID=your-id,GOOGLE_CLIENT_SECRET=your-secret,NODE_ENV=production"
```

## ⚙️ Configuration

### OAuth Configuration

Update these settings in Google Cloud Console for production:

**Authorized JavaScript origins:**
```
https://your-production-domain.com
```

**Authorized redirect URIs:**
```
https://your-production-domain.com/api/auth/callback/google
```

### OAuth Scopes

The application requires these scopes:
- `openid` - User identification
- `email` - User email
- `profile` - User profile
- `https://www.googleapis.com/auth/calendar` - Calendar access
- `https://www.googleapis.com/auth/documents.readonly` - Read Google Docs
- `https://www.googleapis.com/auth/drive.readonly` - Read Google Drive
- `https://www.googleapis.com/auth/admin.directory.resource.calendar.readonly` - Room resources

### Multi-User Setup

For internal use (Google Workspace):
1. Set OAuth consent screen to "Internal"
2. All users in your organization can access automatically

For external use:
1. Set OAuth consent screen to "External"
2. Add test users during development
3. Submit for Google verification for production

See [MULTI-USER-SETUP.md](./MULTI-USER-SETUP.md) for detailed instructions.

## 📚 Documentation

- **[DEPLOYMENT.md](./DEPLOYMENT.md)** - Comprehensive deployment guide
  - Cloud Run deployment
  - GKE deployment
  - Compute Engine deployment
  - CI/CD setup

- **[MULTI-USER-SETUP.md](./MULTI-USER-SETUP.md)** - Multi-user configuration
  - OAuth setup
  - Internal vs external users
  - Security model
  - Troubleshooting

- **[PRODUCTION-CHECKLIST.md](./PRODUCTION-CHECKLIST.md)** - Pre-deployment checklist
  - Security review
  - OAuth configuration
  - Testing procedures
  - Monitoring setup

- **[DOCKER-QUICKSTART.md](./DOCKER-QUICKSTART.md)** - Docker quick reference
  - Common commands
  - Troubleshooting
  - Best practices

## 🏗️ Architecture

### Authentication Flow

```
User → Sign in with Google → OAuth → Google Auth Server
  ↓
Tokens stored in encrypted JWT session
  ↓
Each API call → Extract tokens from session → Call Google APIs
```

### Token Management

- **Development**: Tokens cached in memory + optional file storage
- **Production**: Tokens stored in encrypted NextAuth session (stateless)
- **Security**: Each user has their own session with their own tokens

### Calendar Event Creation

```
1. User imports schedule from Google Doc
2. Parse document into structured data
3. Create FIRST event with NEW Google Meet link
4. Extract Meet conference data
5. Create REMAINING events with SAME Meet link
6. Optional: Create room hold with SAME Meet link
```

### Technology Stack

- **Framework**: Next.js 15 (App Router)
- **Auth**: NextAuth.js
- **APIs**: Google Calendar, Docs, Drive, Admin SDK
- **Deployment**: Docker + Google Cloud Run
- **Language**: TypeScript
- **Styling**: Tailwind CSS

## 🔐 Security

- ✅ OAuth 2.0 authentication
- ✅ Session-based token storage (encrypted)
- ✅ Non-root Docker user
- ✅ Environment variable secrets
- ✅ HTTPS only in production
- ✅ Regular dependency updates

### Best Practices

1. **Never commit** `.env` or `.env.local` files
2. **Use Secret Manager** in production (not environment variables)
3. **Rotate secrets** periodically
4. **Review OAuth scopes** - only request what you need
5. **Monitor API usage** - set up quotas and alerts

## 🐛 Troubleshooting

### Common Issues

**"NO_SECRET" Error**
- Make sure `NEXTAUTH_SECRET` is set
- Verify environment variables are loaded

**"No tokens found"**
- Sign out and sign in again
- Clear browser cookies
- Check OAuth redirect URIs

**Room search not working**
- Verify user has Google Workspace admin privileges
- Check Admin SDK API is enabled
- Confirm correct OAuth scope

**OAuth "redirect_uri_mismatch"**
- Verify redirect URI in Google Cloud Console matches exactly
- Check `NEXTAUTH_URL` environment variable

See detailed troubleshooting in [DEPLOYMENT.md](./DEPLOYMENT.md)

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing feature'`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

## 📄 License

MIT License - see LICENSE file for details

## 🙏 Acknowledgments

- Built with [Next.js](https://nextjs.org/)
- Authentication by [NextAuth.js](https://next-auth.js.org/)
- Google APIs: Calendar, Docs, Drive, Admin SDK
- Deployed on [Google Cloud Run](https://cloud.google.com/run)

## 📧 Support

For issues and questions:
- Check the [Documentation](#documentation)
- Review [Troubleshooting](#troubleshooting)
- Open an issue on GitHub

---

**Made with ❤️ for efficient schedule management**
