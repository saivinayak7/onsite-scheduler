# Docker Quick Start Guide

## ✅ Container Successfully Running!

Your Onsite Scheduler application is now running in a Docker container.

## 🌐 Access Points

- **Dockerized App**: http://localhost:3001
- **Dev Server** (if running): http://localhost:3000

## 📊 Container Info

- **Image Name**: `onsite-scheduler:latest`
- **Container Name**: `onsite-scheduler`
- **Image Size**: ~311 MB
- **Status**: Running and Healthy ✓

## 🎮 Common Commands

### View Container Status
```bash
docker ps | grep onsite-scheduler
```

### View Logs (Live)
```bash
docker logs -f onsite-scheduler
```

### View Logs (Last 50 lines)
```bash
docker logs --tail 50 onsite-scheduler
```

### Stop Container
```bash
docker stop onsite-scheduler
```

### Start Container
```bash
docker start onsite-scheduler
```

### Restart Container
```bash
docker restart onsite-scheduler
```

### Stop and Remove Container
```bash
docker stop onsite-scheduler
docker rm onsite-scheduler
```

### Rebuild and Restart
```bash
# Stop and remove old container
docker stop onsite-scheduler && docker rm onsite-scheduler

# Rebuild image
docker build -t onsite-scheduler:latest .

# Run new container
docker run -d --name onsite-scheduler -p 3001:3000 --env-file .env onsite-scheduler:latest
```

### Check Container Health
```bash
docker inspect --format='{{.State.Health.Status}}' onsite-scheduler
```

### Execute Commands Inside Container
```bash
docker exec -it onsite-scheduler sh
```

### View Resource Usage
```bash
docker stats onsite-scheduler
```

## 🔧 Using the Build Script

The `docker-build.sh` script provides convenient shortcuts:

```bash
# Build and run
./docker-build.sh

# Just build
./docker-build.sh build

# Just run
./docker-build.sh run

# View logs
./docker-build.sh logs

# Stop container
./docker-build.sh stop

# Restart container
./docker-build.sh restart
```

## 🐳 Using Docker Compose

```bash
# Start services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down

# Rebuild and restart
docker-compose up -d --build
```

## 🧪 Testing the Application

### Test Health Endpoint
```bash
curl http://localhost:3001/api/auth/providers
```

### Test in Browser
Open http://localhost:3001 in your browser

## 🚀 Deploy to Google Cloud

### Build and Push to Container Registry
```bash
# Set your project
export PROJECT_ID=your-project-id
gcloud config set project $PROJECT_ID

# Build and push
gcloud builds submit --tag gcr.io/$PROJECT_ID/onsite-scheduler
```

### Deploy to Cloud Run
```bash
gcloud run deploy onsite-scheduler \
  --image gcr.io/$PROJECT_ID/onsite-scheduler \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --memory 512Mi \
  --cpu 1
```

See `DEPLOYMENT.md` for detailed deployment instructions.

## 🔍 Troubleshooting

### Container Won't Start
```bash
# Check logs for errors
docker logs onsite-scheduler

# Check if port is already in use
lsof -i :3001

# Try running on a different port
docker run -d --name onsite-scheduler -p 3002:3000 --env-file .env onsite-scheduler:latest
```

### Environment Variables Not Loading
```bash
# Check .env file exists
cat .env

# Verify container has correct env vars
docker exec onsite-scheduler env | grep NEXTAUTH
```

### Health Check Failing
```bash
# Check if app is responding
curl http://localhost:3001/api/auth/providers

# Inspect health status
docker inspect onsite-scheduler | grep -A 10 Health
```

### Rebuild After Code Changes
```bash
# Remove old container and image
docker stop onsite-scheduler
docker rm onsite-scheduler
docker rmi onsite-scheduler:latest

# Rebuild
docker build -t onsite-scheduler:latest .
docker run -d --name onsite-scheduler -p 3001:3000 --env-file .env onsite-scheduler:latest
```

## 📝 Notes

- The container runs as a non-root user (`nextjs`) for security
- Health checks run every 30 seconds
- The container automatically restarts unless stopped manually
- Environment variables are loaded from `.env` file
- Static assets are served from the `/public` directory
- The standalone Next.js build is optimized for production

## 🎯 Next Steps

1. **Test the application**: Visit http://localhost:3001
2. **Review deployment docs**: See `DEPLOYMENT.md` for production deployment
3. **Check production checklist**: Review `PRODUCTION-CHECKLIST.md` before deploying

---

For more information, see:
- `DEPLOYMENT.md` - Full deployment guide
- `PRODUCTION-CHECKLIST.md` - Pre-deployment checklist
- `README.md` - Application documentation
