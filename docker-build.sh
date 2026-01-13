#!/bin/bash

# Docker Build and Run Script for Onsite Scheduler
# This script helps you quickly build and test the Docker container locally

set -e

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Configuration
IMAGE_NAME="onsite-scheduler"
CONTAINER_NAME="onsite-scheduler"
PORT=3000

echo -e "${BLUE}Onsite Scheduler - Docker Build Script${NC}"
echo "=========================================="

# Check if .env file exists
if [ ! -f ".env" ]; then
    echo -e "${RED}Error: .env file not found!${NC}"
    echo "Please create a .env file from env.example:"
    echo "  cp env.example .env"
    echo "  # Then edit .env with your credentials"
    exit 1
fi

# Function to build the image
build_image() {
    echo -e "\n${BLUE}Building Docker image...${NC}"
    docker build -t $IMAGE_NAME:latest .
    echo -e "${GREEN}✓ Image built successfully${NC}"
}

# Function to stop and remove existing container
stop_container() {
    if [ "$(docker ps -aq -f name=$CONTAINER_NAME)" ]; then
        echo -e "\n${BLUE}Stopping existing container...${NC}"
        docker stop $CONTAINER_NAME 2>/dev/null || true
        docker rm $CONTAINER_NAME 2>/dev/null || true
        echo -e "${GREEN}✓ Container stopped and removed${NC}"
    fi
}

# Function to run the container
run_container() {
    echo -e "\n${BLUE}Starting container...${NC}"
    docker run -d \
        --name $CONTAINER_NAME \
        -p $PORT:3000 \
        --env-file .env \
        $IMAGE_NAME:latest
    
    echo -e "${GREEN}✓ Container started successfully${NC}"
    echo -e "\n${GREEN}Application running at: http://localhost:$PORT${NC}"
    echo -e "\nTo view logs:"
    echo -e "  docker logs -f $CONTAINER_NAME"
    echo -e "\nTo stop:"
    echo -e "  docker stop $CONTAINER_NAME"
}

# Function to show logs
show_logs() {
    echo -e "\n${BLUE}Showing container logs (Ctrl+C to exit)...${NC}"
    docker logs -f $CONTAINER_NAME
}

# Parse command line arguments
case "${1:-build-and-run}" in
    build)
        build_image
        ;;
    run)
        stop_container
        run_container
        ;;
    build-and-run)
        build_image
        stop_container
        run_container
        ;;
    logs)
        show_logs
        ;;
    stop)
        stop_container
        ;;
    restart)
        stop_container
        run_container
        ;;
    *)
        echo "Usage: $0 {build|run|build-and-run|logs|stop|restart}"
        echo ""
        echo "Commands:"
        echo "  build          - Build the Docker image"
        echo "  run            - Run the container (stops existing if running)"
        echo "  build-and-run  - Build and run (default)"
        echo "  logs           - Show container logs"
        echo "  stop           - Stop and remove the container"
        echo "  restart        - Restart the container"
        exit 1
        ;;
esac
