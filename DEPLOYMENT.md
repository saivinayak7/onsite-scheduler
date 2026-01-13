# Docker Deployment Guide

This guide covers how to build, run, and deploy the Onsite Scheduler application using Docker and Google Cloud Platform.

## Table of Contents

- [Local Docker Setup](#local-docker-setup)
- [Building the Docker Image](#building-the-docker-image)
- [Running with Docker Compose](#running-with-docker-compose)
- [Google Cloud Deployment](#google-cloud-deployment)
  - [Cloud Run](#cloud-run-deployment)
  - [Google Kubernetes Engine (GKE)](#gke-deployment)
  - [Compute Engine](#compute-engine-deployment)
- [Environment Variables](#environment-variables)
- [Troubleshooting](#troubleshooting)

---

## Local Docker Setup

### Prerequisites

- Docker Desktop (v20.10+) or Docker Engine
- Docker Compose (v2.0+)
- Google Cloud credentials configured

### 1. Configure Environment Variables

Copy the example environment file and fill in your values:

```bash
cp env.example .env
```

Edit `.env` and add your credentials:

```env
NEXTAUTH_SECRET=your-generated-secret-here
NEXTAUTH_URL=http://localhost:3000
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
NODE_ENV=production
```

Generate `NEXTAUTH_SECRET`:
```bash
openssl rand -base64 32
```

---

## Building the Docker Image

### Build the image locally:

```bash
docker build -t onsite-scheduler:latest .
```

### Build with specific tag:

```bash
docker build -t onsite-scheduler:v1.0.0 .
```

### Build for multi-platform (ARM64 + AMD64):

```bash
docker buildx build --platform linux/amd64,linux/arm64 -t onsite-scheduler:latest .
```

---

## Running with Docker Compose

### Start the application:

```bash
docker-compose up -d
```

### View logs:

```bash
docker-compose logs -f
```

### Stop the application:

```bash
docker-compose down
```

### Rebuild and restart:

```bash
docker-compose up -d --build
```

### Access the application:

Open your browser to: http://localhost:3000

---

## Google Cloud Deployment

### Initial Setup

1. **Install Google Cloud SDK**:
   ```bash
   # macOS
   brew install google-cloud-sdk
   
   # Or download from: https://cloud.google.com/sdk/docs/install
   ```

2. **Authenticate**:
   ```bash
   gcloud auth login
   gcloud auth configure-docker
   ```

3. **Set your project**:
   ```bash
   gcloud config set project YOUR_PROJECT_ID
   ```

---

## Cloud Run Deployment

Cloud Run is the recommended option for serverless, auto-scaling deployment.

### 1. Update OAuth Redirect URIs

Before deploying, update your Google OAuth configuration:

1. Go to [Google Cloud Console - Credentials](https://console.cloud.google.com/apis/credentials)
2. Select your OAuth 2.0 Client ID
3. Add your Cloud Run URL to **Authorized JavaScript origins**:
   ```
   https://your-service-name-xxxxxx-uc.a.run.app
   ```
4. Add to **Authorized redirect URIs**:
   ```
   https://your-service-name-xxxxxx-uc.a.run.app/api/auth/callback/google
   ```

### 2. Build and Push to Google Container Registry

```bash
# Set variables
export PROJECT_ID=$(gcloud config get-value project)
export SERVICE_NAME=onsite-scheduler
export REGION=us-central1

# Build and push to Artifact Registry
gcloud builds submit --tag gcr.io/$PROJECT_ID/$SERVICE_NAME
```

### 3. Deploy to Cloud Run

```bash
# Deploy with environment variables
gcloud run deploy $SERVICE_NAME \
  --image gcr.io/$PROJECT_ID/$SERVICE_NAME \
  --platform managed \
  --region $REGION \
  --allow-unauthenticated \
  --port 3000 \
  --memory 512Mi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 10 \
  --set-env-vars "NODE_ENV=production" \
  --set-env-vars "NEXTAUTH_URL=https://your-service-url" \
  --set-secrets "NEXTAUTH_SECRET=nextauth-secret:latest" \
  --set-secrets "GOOGLE_CLIENT_ID=google-client-id:latest" \
  --set-secrets "GOOGLE_CLIENT_SECRET=google-client-secret:latest"
```

### 4. Using Secret Manager (Recommended)

Store sensitive credentials in Google Secret Manager:

```bash
# Create secrets
echo -n "your-nextauth-secret" | gcloud secrets create nextauth-secret --data-file=-
echo -n "your-google-client-id" | gcloud secrets create google-client-id --data-file=-
echo -n "your-google-client-secret" | gcloud secrets create google-client-secret --data-file=-

# Grant Cloud Run access to secrets
gcloud secrets add-iam-policy-binding nextauth-secret \
  --member="serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"

gcloud secrets add-iam-policy-binding google-client-id \
  --member="serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"

gcloud secrets add-iam-policy-binding google-client-secret \
  --member="serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

### 5. Update Cloud Run Deployment with Secrets

```bash
gcloud run deploy $SERVICE_NAME \
  --image gcr.io/$PROJECT_ID/$SERVICE_NAME \
  --platform managed \
  --region $REGION \
  --allow-unauthenticated \
  --update-secrets "NEXTAUTH_SECRET=nextauth-secret:latest,GOOGLE_CLIENT_ID=google-client-id:latest,GOOGLE_CLIENT_SECRET=google-client-secret:latest"
```

### 6. Get the Service URL

```bash
gcloud run services describe $SERVICE_NAME --region $REGION --format 'value(status.url)'
```

### 7. Update NEXTAUTH_URL

Update the `NEXTAUTH_URL` environment variable with your Cloud Run URL:

```bash
export SERVICE_URL=$(gcloud run services describe $SERVICE_NAME --region $REGION --format 'value(status.url)')

gcloud run services update $SERVICE_NAME \
  --region $REGION \
  --update-env-vars "NEXTAUTH_URL=$SERVICE_URL"
```

---

## GKE Deployment

For production workloads requiring more control.

### 1. Create a GKE Cluster

```bash
gcloud container clusters create onsite-scheduler-cluster \
  --zone us-central1-a \
  --num-nodes 3 \
  --machine-type n1-standard-2 \
  --enable-autoscaling \
  --min-nodes 1 \
  --max-nodes 5
```

### 2. Get Cluster Credentials

```bash
gcloud container clusters get-credentials onsite-scheduler-cluster --zone us-central1-a
```

### 3. Create Kubernetes Secrets

```bash
kubectl create secret generic onsite-scheduler-secrets \
  --from-literal=NEXTAUTH_SECRET='your-secret' \
  --from-literal=GOOGLE_CLIENT_ID='your-client-id' \
  --from-literal=GOOGLE_CLIENT_SECRET='your-client-secret'
```

### 4. Create Deployment YAML

Create `k8s-deployment.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: onsite-scheduler
spec:
  replicas: 3
  selector:
    matchLabels:
      app: onsite-scheduler
  template:
    metadata:
      labels:
        app: onsite-scheduler
    spec:
      containers:
      - name: onsite-scheduler
        image: gcr.io/YOUR_PROJECT_ID/onsite-scheduler:latest
        ports:
        - containerPort: 3000
        env:
        - name: NODE_ENV
          value: "production"
        - name: NEXTAUTH_URL
          value: "https://your-domain.com"
        - name: NEXTAUTH_SECRET
          valueFrom:
            secretKeyRef:
              name: onsite-scheduler-secrets
              key: NEXTAUTH_SECRET
        - name: GOOGLE_CLIENT_ID
          valueFrom:
            secretKeyRef:
              name: onsite-scheduler-secrets
              key: GOOGLE_CLIENT_ID
        - name: GOOGLE_CLIENT_SECRET
          valueFrom:
            secretKeyRef:
              name: onsite-scheduler-secrets
              key: GOOGLE_CLIENT_SECRET
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
        livenessProbe:
          httpGet:
            path: /api/auth/providers
            port: 3000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /api/auth/providers
            port: 3000
          initialDelaySeconds: 5
          periodSeconds: 5
---
apiVersion: v1
kind: Service
metadata:
  name: onsite-scheduler-service
spec:
  type: LoadBalancer
  selector:
    app: onsite-scheduler
  ports:
  - port: 80
    targetPort: 3000
```

### 5. Apply the Deployment

```bash
kubectl apply -f k8s-deployment.yaml
```

### 6. Get the External IP

```bash
kubectl get service onsite-scheduler-service
```

---

## Compute Engine Deployment

For traditional VM-based deployment.

### 1. Create a VM Instance

```bash
gcloud compute instances create onsite-scheduler-vm \
  --zone us-central1-a \
  --machine-type e2-medium \
  --image-family cos-stable \
  --image-project cos-cloud \
  --boot-disk-size 20GB \
  --tags http-server,https-server
```

### 2. SSH into the VM

```bash
gcloud compute ssh onsite-scheduler-vm --zone us-central1-a
```

### 3. Install Docker (if not using Container-Optimized OS)

```bash
# For Container-Optimized OS, Docker is already installed
# For other OS:
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
```

### 4. Pull and Run the Container

```bash
# Authenticate Docker with GCR
gcloud auth configure-docker

# Pull the image
docker pull gcr.io/YOUR_PROJECT_ID/onsite-scheduler:latest

# Run the container
docker run -d \
  --name onsite-scheduler \
  --restart unless-stopped \
  -p 80:3000 \
  -e NEXTAUTH_SECRET='your-secret' \
  -e NEXTAUTH_URL='http://your-vm-ip' \
  -e GOOGLE_CLIENT_ID='your-client-id' \
  -e GOOGLE_CLIENT_SECRET='your-client-secret' \
  -e NODE_ENV='production' \
  gcr.io/YOUR_PROJECT_ID/onsite-scheduler:latest
```

### 5. Configure Firewall Rules

```bash
gcloud compute firewall-rules create allow-http \
  --allow tcp:80 \
  --target-tags http-server

gcloud compute firewall-rules create allow-https \
  --allow tcp:443 \
  --target-tags https-server
```

---

## Environment Variables

### Required Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `NEXTAUTH_SECRET` | Secret for NextAuth.js session encryption | Generate with `openssl rand -base64 32` |
| `NEXTAUTH_URL` | Full URL of your application | `https://your-app.run.app` |
| `GOOGLE_CLIENT_ID` | OAuth 2.0 Client ID from Google Cloud Console | `xxx.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | OAuth 2.0 Client Secret from Google Cloud Console | `GOCSPX-xxx` |
| `NODE_ENV` | Node environment | `production` |

---

## Troubleshooting

### Container won't start

**Check logs:**
```bash
# Docker Compose
docker-compose logs

# Cloud Run
gcloud run services logs tail $SERVICE_NAME --region $REGION

# GKE
kubectl logs -l app=onsite-scheduler
```

### OAuth redirect_uri_mismatch error

1. Check that your `NEXTAUTH_URL` environment variable matches your deployment URL
2. Verify redirect URIs in Google Cloud Console include:
   - `https://your-domain.com/api/auth/callback/google`

### Health check failing

**Test the health endpoint:**
```bash
curl http://localhost:3000/api/auth/providers
```

Should return JSON with available auth providers.

### Image build failures

**Clear Docker cache and rebuild:**
```bash
docker builder prune
docker build --no-cache -t onsite-scheduler:latest .
```

### Cloud Run deployment fails

**Common issues:**
- Image not pushed to GCR: Verify with `gcloud container images list`
- Insufficient permissions: Check service account has required roles
- Memory limits: Increase `--memory` flag (minimum 512Mi recommended)

### Environment variables not loading

**Verify secrets are accessible:**
```bash
gcloud secrets describe secret-name
gcloud secrets versions access latest --secret="secret-name"
```

---

## CI/CD Pipeline

### GitHub Actions Example

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to Cloud Run

on:
  push:
    branches: [ main ]

env:
  PROJECT_ID: your-project-id
  SERVICE_NAME: onsite-scheduler
  REGION: us-central1

jobs:
  deploy:
    runs-on: ubuntu-latest
    
    steps:
    - name: Checkout code
      uses: actions/checkout@v3
    
    - name: Set up Cloud SDK
      uses: google-github-actions/setup-gcloud@v1
      with:
        service_account_key: ${{ secrets.GCP_SA_KEY }}
        project_id: ${{ env.PROJECT_ID }}
    
    - name: Configure Docker
      run: gcloud auth configure-docker
    
    - name: Build image
      run: docker build -t gcr.io/$PROJECT_ID/$SERVICE_NAME:$GITHUB_SHA .
    
    - name: Push image
      run: docker push gcr.io/$PROJECT_ID/$SERVICE_NAME:$GITHUB_SHA
    
    - name: Deploy to Cloud Run
      run: |
        gcloud run deploy $SERVICE_NAME \
          --image gcr.io/$PROJECT_ID/$SERVICE_NAME:$GITHUB_SHA \
          --region $REGION \
          --platform managed \
          --allow-unauthenticated
```

---

## Best Practices

1. **Use Secret Manager** for sensitive credentials instead of environment variables
2. **Enable Container Registry vulnerability scanning**
3. **Set up monitoring and alerting** with Cloud Monitoring
4. **Use Cloud CDN** for static assets if serving global users
5. **Configure custom domain** with Cloud Load Balancer
6. **Implement proper logging** with Cloud Logging
7. **Set up backup and disaster recovery** procedures
8. **Use least privilege IAM roles** for service accounts
9. **Enable Binary Authorization** for production deployments
10. **Implement rate limiting** for API endpoints

---

## Support

For issues or questions:
- Check the main [README.md](./README.md) for application-specific documentation
- Review Google Cloud documentation: https://cloud.google.com/docs
- File an issue in the project repository

---

## License

MIT
