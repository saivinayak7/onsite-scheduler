.PHONY: build run stop clean deploy deploy-local logs test health install dev

# Variables
IMAGE_NAME = onsite-scheduler
CONTAINER_NAME = onsite-scheduler
PORT = 3001
INTERNAL_PORT = 3000
PROJECT_NAME = onsite-scheduler

# Installation and Development
install:
	@echo "Installing dependencies..."
	npm install

dev:
	@echo "Starting development server..."
	npm run dev

# Docker Local Build and Run
build:
	@echo "Building Docker image..."
	docker build -t $(IMAGE_NAME):latest .

run: stop
	@echo "Starting container on port $(PORT)..."
	docker run -d \
		--name $(CONTAINER_NAME) \
		-p $(PORT):$(INTERNAL_PORT) \
		--env-file .env \
		$(IMAGE_NAME):latest
	@echo "✓ Container started successfully"
	@echo "✓ Server running at http://localhost:$(PORT)"
	@echo ""
	@echo "Useful commands:"
	@echo "  make logs    - View container logs"
	@echo "  make health  - Check container health"
	@echo "  make stop    - Stop the container"

run-interactive:
	@echo "Starting container in interactive mode..."
	docker run --rm -it \
		--name $(CONTAINER_NAME) \
		-p $(PORT):$(INTERNAL_PORT) \
		--env-file .env \
		$(IMAGE_NAME):latest

stop:
	@echo "Stopping container..."
	@docker stop $(CONTAINER_NAME) 2>/dev/null || true
	@docker rm $(CONTAINER_NAME) 2>/dev/null || true

clean: stop
	@echo "Cleaning up Docker images..."
	@docker rmi $(IMAGE_NAME):latest 2>/dev/null || true
	@echo "✓ Cleanup complete"

restart: stop run

# Docker Compose
compose-up:
	@echo "Starting services with Docker Compose..."
	docker-compose up -d
	@echo "✓ Services started"

compose-down:
	@echo "Stopping Docker Compose services..."
	docker-compose down

compose-logs:
	docker-compose logs -f

# Apps Platform Deployment
deploy:
	@echo "Deploying to Apps Platform (Google Cloud)..."
	@echo "Project: $(PROJECT_NAME)"
	@echo ""
	apps-platform app deploy
	@echo ""
	@echo "Setting environment variables..."
	@if [ -f ".env" ]; then \
		export $$(cat .env | xargs) && \
		gcloud run services update $(PROJECT_NAME) \
			--region us-west1 \
			--project $${GCP_PROJECT:-experimental-apps-v2} \
			--update-env-vars "NEXTAUTH_URL=$${NEXTAUTH_URL},NEXTAUTH_SECRET=$${NEXTAUTH_SECRET},GOOGLE_CLIENT_ID=$${GOOGLE_CLIENT_ID},GOOGLE_CLIENT_SECRET=$${GOOGLE_CLIENT_SECRET},NODE_ENV=production" \
			--quiet && \
		echo "✓ Environment variables configured"; \
	else \
		echo "⚠ Warning: .env file not found. Skipping environment variable configuration."; \
		echo "  Run 'cp env.example .env' and configure your variables."; \
	fi
	@echo "✓ Deployment complete"

deploy-local: build run
	@echo "✓ Local deployment complete"

deploy-status:
	@echo "Checking deployment status..."
	apps-platform app status

deploy-logs:
	@echo "Fetching deployment logs..."
	apps-platform app logs --follow

deploy-info:
	@echo "Getting app information..."
	apps-platform app info

# Monitoring and Debugging
logs:
	@echo "Tailing container logs (Ctrl+C to exit)..."
	docker logs -f $(CONTAINER_NAME)

health:
	@echo "Checking container health..."
	@docker ps --filter name=$(CONTAINER_NAME) --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
	@echo ""
	@echo "Testing health endpoint..."
	@curl -s http://localhost:$(PORT)/api/auth/providers | head -c 100 && echo "" || echo "❌ Health check failed"

test:
	@echo "Testing application endpoints..."
	@echo "1. Health check endpoint:"
	@curl -s http://localhost:$(PORT)/api/auth/providers | head -c 200
	@echo "\n\n2. Main page:"
	@curl -s http://localhost:$(PORT) | head -c 200
	@echo "\n"

shell:
	@echo "Opening shell in container..."
	docker exec -it $(CONTAINER_NAME) sh

# Google Cloud Direct Deployment (alternative)
gcloud-build:
	@echo "Building with Google Cloud Build..."
	gcloud builds submit --tag gcr.io/$$(gcloud config get-value project)/$(PROJECT_NAME)

gcloud-deploy:
	@echo "Deploying to Cloud Run..."
	gcloud run deploy $(PROJECT_NAME) \
		--image gcr.io/$$(gcloud config get-value project)/$(PROJECT_NAME) \
		--platform managed \
		--region us-central1 \
		--allow-unauthenticated \
		--memory 512Mi \
		--cpu 1 \
		--min-instances 0 \
		--max-instances 10

gcloud-logs:
	@echo "Fetching Cloud Run logs..."
	gcloud run services logs tail $(PROJECT_NAME) --region us-central1

# Utility commands
ps:
	@docker ps -a | grep $(CONTAINER_NAME) || echo "No containers found"

images:
	@docker images | grep $(IMAGE_NAME) || echo "No images found"

prune:
	@echo "Pruning Docker system..."
	docker system prune -f

help:
	@echo "Onsite Scheduler - Makefile Commands"
	@echo "======================================"
	@echo ""
	@echo "Development:"
	@echo "  make install          - Install npm dependencies"
	@echo "  make dev              - Start development server"
	@echo ""
	@echo "Docker Local:"
	@echo "  make build            - Build Docker image"
	@echo "  make run              - Build and run container"
	@echo "  make stop             - Stop and remove container"
	@echo "  make restart          - Restart container"
	@echo "  make logs             - View container logs"
	@echo "  make health           - Check container health"
	@echo "  make shell            - Open shell in container"
	@echo ""
	@echo "Docker Compose:"
	@echo "  make compose-up       - Start with docker-compose"
	@echo "  make compose-down     - Stop docker-compose"
	@echo "  make compose-logs     - View compose logs"
	@echo ""
	@echo "Apps Platform Deployment:"
	@echo "  make deploy           - Deploy to Apps Platform"
	@echo "  make deploy-status    - Check deployment status"
	@echo "  make deploy-logs      - View deployment logs"
	@echo "  make deploy-info      - Get app information"
	@echo ""
	@echo "Google Cloud Direct:"
	@echo "  make gcloud-build     - Build with Cloud Build"
	@echo "  make gcloud-deploy    - Deploy to Cloud Run"
	@echo "  make gcloud-logs      - View Cloud Run logs"
	@echo ""
	@echo "Utilities:"
	@echo "  make test             - Test application endpoints"
	@echo "  make clean            - Clean up Docker resources"
	@echo "  make prune            - Prune Docker system"
	@echo "  make help             - Show this help message"
	@echo ""
