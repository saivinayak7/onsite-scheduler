# Production Deployment Checklist

Use this checklist before deploying to production.

## Pre-Deployment

### Google Cloud Configuration

- [ ] Google Cloud project created
- [ ] Billing enabled on the project
- [ ] Required APIs enabled:
  - [ ] Google Calendar API
  - [ ] Google Docs API
  - [ ] Google Drive API
  - [ ] Admin Directory API
  - [ ] Cloud Run API (if using Cloud Run)
  - [ ] Container Registry API
  - [ ] Secret Manager API

### OAuth Configuration

- [ ] OAuth 2.0 Client ID created in Google Cloud Console
- [ ] OAuth consent screen configured
- [ ] Required scopes added:
  - [ ] `openid`
  - [ ] `email`
  - [ ] `profile`
  - [ ] `https://www.googleapis.com/auth/calendar`
  - [ ] `https://www.googleapis.com/auth/documents.readonly`
  - [ ] `https://www.googleapis.com/auth/drive.readonly`
  - [ ] `https://www.googleapis.com/auth/admin.directory.resource.calendar.readonly`
- [ ] Production domain added to Authorized JavaScript origins
- [ ] Production callback URL added to Authorized redirect URIs:
  - Format: `https://your-domain.com/api/auth/callback/google`

### Environment Variables

- [ ] `NEXTAUTH_SECRET` generated (use `openssl rand -base64 32`)
- [ ] `NEXTAUTH_URL` set to production URL
- [ ] `GOOGLE_CLIENT_ID` configured
- [ ] `GOOGLE_CLIENT_SECRET` configured
- [ ] `NODE_ENV` set to `production`

### Security

- [ ] Secrets stored in Google Secret Manager (not environment variables)
- [ ] IAM roles configured with least privilege
- [ ] Service accounts created for application
- [ ] API keys restricted (if using any)
- [ ] OAuth consent screen verified/published (if needed for external users)

## Docker Build

### Local Testing

- [ ] Docker image builds successfully:
  ```bash
  docker build -t onsite-scheduler:latest .
  ```
- [ ] Container runs locally:
  ```bash
  docker-compose up -d
  ```
- [ ] Application accessible at http://localhost:3000
- [ ] OAuth flow works correctly
- [ ] Can create calendar events
- [ ] Health check endpoint responds:
  ```bash
  curl http://localhost:3000/api/auth/providers
  ```

### Image Optimization

- [ ] Multi-stage build used (reduces image size)
- [ ] Standalone output mode enabled in next.config.ts
- [ ] Only production dependencies included
- [ ] .dockerignore configured to exclude dev files

## Cloud Deployment

### Container Registry

- [ ] Image pushed to Google Container Registry:
  ```bash
  gcloud builds submit --tag gcr.io/PROJECT_ID/onsite-scheduler
  ```
- [ ] Image vulnerability scan completed
- [ ] No critical vulnerabilities found

### Cloud Run (if applicable)

- [ ] Service deployed successfully
- [ ] Environment variables/secrets configured
- [ ] NEXTAUTH_URL updated with Cloud Run URL
- [ ] Minimum instances configured (if needed for response time)
- [ ] Maximum instances configured (for cost control)
- [ ] Memory allocation appropriate (minimum 512Mi for Next.js)
- [ ] CPU allocation configured
- [ ] Timeout settings appropriate
- [ ] Custom domain configured (optional)
- [ ] SSL certificate configured

### GKE (if applicable)

- [ ] Cluster created with appropriate machine types
- [ ] Autoscaling configured
- [ ] Kubernetes secrets created
- [ ] Deployment manifests applied
- [ ] Service/LoadBalancer configured
- [ ] Ingress configured (if needed)
- [ ] Health checks configured
- [ ] Resource limits set

### Compute Engine (if applicable)

- [ ] VM instance created with appropriate specs
- [ ] Docker installed on VM
- [ ] Image pulled from Container Registry
- [ ] Container running with restart policy
- [ ] Firewall rules configured
- [ ] Static IP assigned (optional)
- [ ] Load balancer configured (for multiple instances)

## Post-Deployment

### Testing

- [ ] Application accessible via production URL
- [ ] OAuth flow works with production credentials
- [ ] Can sign in successfully
- [ ] Can create calendar events
- [ ] Calendar events appear in Google Calendar
- [ ] Document import functionality works (if applicable)
- [ ] All API endpoints responding correctly
- [ ] No console errors in browser

### Monitoring & Logging

- [ ] Cloud Logging configured
- [ ] Log queries created for common errors
- [ ] Cloud Monitoring dashboards created
- [ ] Uptime checks configured
- [ ] Alert policies created:
  - [ ] High error rate
  - [ ] High latency
  - [ ] Low availability
  - [ ] High memory usage
  - [ ] High CPU usage
- [ ] Notification channels configured (email, Slack, etc.)

### Performance

- [ ] Response times acceptable (<1s for most requests)
- [ ] Cold start times acceptable (Cloud Run)
- [ ] Memory usage within limits
- [ ] No memory leaks detected
- [ ] Autoscaling working correctly

### Documentation

- [ ] Deployment process documented
- [ ] Environment variables documented
- [ ] Troubleshooting guide available
- [ ] Rollback procedure documented
- [ ] Team members trained on deployment

## Ongoing Maintenance

### Regular Tasks

- [ ] Review logs weekly for errors
- [ ] Check security updates monthly
- [ ] Review and optimize costs monthly
- [ ] Update dependencies quarterly
- [ ] Review and update OAuth scopes as needed
- [ ] Rotate secrets periodically

### Disaster Recovery

- [ ] Backup procedure defined
- [ ] Restore procedure tested
- [ ] Incident response plan created
- [ ] On-call rotation defined (if applicable)

## Cost Optimization

- [ ] Autoscaling configured to scale to zero (Cloud Run)
- [ ] Instance sizes appropriate for workload
- [ ] Logging retention period set
- [ ] Old container images cleaned up
- [ ] Budget alerts configured

## Compliance & Privacy

- [ ] Data retention policies defined
- [ ] Privacy policy updated (if collecting user data)
- [ ] Terms of service updated
- [ ] GDPR compliance verified (if applicable)
- [ ] Data encryption at rest enabled
- [ ] Data encryption in transit enabled (HTTPS)

---

## Quick Commands Reference

### Build and Deploy to Cloud Run
```bash
export PROJECT_ID=your-project-id
gcloud builds submit --tag gcr.io/$PROJECT_ID/onsite-scheduler
gcloud run deploy onsite-scheduler \
  --image gcr.io/$PROJECT_ID/onsite-scheduler \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated
```

### View Logs
```bash
# Cloud Run
gcloud run services logs tail onsite-scheduler --region us-central1

# Docker Compose
docker-compose logs -f
```

### Update Environment Variables
```bash
# Cloud Run
gcloud run services update onsite-scheduler \
  --update-env-vars KEY=VALUE \
  --region us-central1
```

### Rollback Deployment
```bash
# Cloud Run - list revisions
gcloud run revisions list --service onsite-scheduler --region us-central1

# Rollback to specific revision
gcloud run services update-traffic onsite-scheduler \
  --to-revisions REVISION_NAME=100 \
  --region us-central1
```

---

## Support Contacts

- **Technical Lead:** [Name/Email]
- **DevOps Team:** [Email/Slack]
- **On-Call:** [PagerDuty/Phone]
- **Google Cloud Support:** [Support Level]

---

**Last Updated:** [Date]
**Version:** 1.0.0
