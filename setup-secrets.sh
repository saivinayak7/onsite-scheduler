#!/bin/bash

# Setup Secrets for Onsite Scheduler Deployment
# This script creates the necessary secrets in Google Secret Manager

set -e

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}=== Onsite Scheduler - Secret Setup ===${NC}"
echo ""

# Project configuration
PROJECT_ID="experimental-apps-v2"
DEPLOYMENT_URL="https://onsite-scheduler.experimental.apps.applied.dev"

echo -e "${YELLOW}Project: ${PROJECT_ID}${NC}"
echo -e "${YELLOW}Deployment URL: ${DEPLOYMENT_URL}${NC}"
echo ""

# Check if .env or .env.local exists
if [ -f ".env.local" ]; then
    ENV_FILE=".env.local"
elif [ -f ".env" ]; then
    ENV_FILE=".env"
else
    echo -e "${RED}Error: No .env or .env.local file found!${NC}"
    echo "Please create one with your credentials first."
    exit 1
fi

echo -e "${BLUE}Reading credentials from ${ENV_FILE}...${NC}"

# Function to extract value from env file
get_env_value() {
    grep "^$1=" "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'"
}

# Get values from env file
NEXTAUTH_SECRET=$(get_env_value "NEXTAUTH_SECRET")
GOOGLE_CLIENT_ID=$(get_env_value "GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET=$(get_env_value "GOOGLE_CLIENT_SECRET")

# Validate we have all required values
if [ -z "$NEXTAUTH_SECRET" ]; then
    echo -e "${YELLOW}Warning: NEXTAUTH_SECRET not found. Generating new one...${NC}"
    NEXTAUTH_SECRET=$(openssl rand -base64 32)
fi

if [ -z "$GOOGLE_CLIENT_ID" ]; then
    echo -e "${RED}Error: GOOGLE_CLIENT_ID not found in ${ENV_FILE}${NC}"
    exit 1
fi

if [ -z "$GOOGLE_CLIENT_SECRET" ]; then
    echo -e "${RED}Error: GOOGLE_CLIENT_SECRET not found in ${ENV_FILE}${NC}"
    exit 1
fi

echo -e "${GREEN}✓ All required values found${NC}"
echo ""

# Function to create or update secret
create_or_update_secret() {
    local SECRET_NAME=$1
    local SECRET_VALUE=$2
    local DISPLAY_NAME=$3
    
    echo -e "${BLUE}Setting up ${DISPLAY_NAME}...${NC}"
    
    # Check if secret exists
    if gcloud secrets describe "$SECRET_NAME" --project="$PROJECT_ID" &>/dev/null; then
        echo "  Secret exists, adding new version..."
        echo -n "$SECRET_VALUE" | gcloud secrets versions add "$SECRET_NAME" \
            --data-file=- \
            --project="$PROJECT_ID"
    else
        echo "  Creating new secret..."
        echo -n "$SECRET_VALUE" | gcloud secrets create "$SECRET_NAME" \
            --data-file=- \
            --project="$PROJECT_ID"
    fi
    
    echo -e "${GREEN}  ✓ ${DISPLAY_NAME} configured${NC}"
}

# Create/update secrets
create_or_update_secret "nextauth-secret" "$NEXTAUTH_SECRET" "NEXTAUTH_SECRET"
create_or_update_secret "nextauth-url" "$DEPLOYMENT_URL" "NEXTAUTH_URL"
create_or_update_secret "google-client-id" "$GOOGLE_CLIENT_ID" "GOOGLE_CLIENT_ID"
create_or_update_secret "google-client-secret" "$GOOGLE_CLIENT_SECRET" "GOOGLE_CLIENT_SECRET"

echo ""
echo -e "${GREEN}=== All Secrets Configured Successfully! ===${NC}"
echo ""
echo -e "${YELLOW}Next steps:${NC}"
echo "1. Redeploy your application:"
echo -e "   ${BLUE}make deploy${NC}"
echo ""
echo "2. Update your OAuth redirect URIs in Google Cloud Console:"
echo -e "   ${BLUE}https://console.cloud.google.com/apis/credentials${NC}"
echo ""
echo "   Add these URIs:"
echo -e "   - Authorized JavaScript origins: ${YELLOW}${DEPLOYMENT_URL}${NC}"
echo -e "   - Authorized redirect URIs: ${YELLOW}${DEPLOYMENT_URL}/api/auth/callback/google${NC}"
echo ""
