import { promises as fs } from "fs";
import path from "path";

const TOKEN_PATH = path.join(process.cwd(), "token.json");

export interface TokenData {
  access_token: string;
  refresh_token: string;
  expires_at: number;
}

// In-memory token cache (for current request/session)
let tokenCache: TokenData | null = null;

export async function saveTokens(tokens: TokenData): Promise<void> {
  try {
    // Cache in memory first
    tokenCache = tokens;
    
    // Try to save to file (works locally, fails gracefully in production)
    if (process.env.NODE_ENV === 'development') {
      await fs.writeFile(TOKEN_PATH, JSON.stringify(tokens, null, 2));
      console.log("Tokens saved to token.json");
    } else {
      console.log("Tokens cached in memory (production mode)");
    }
  } catch (error) {
    console.error("Error saving tokens:", error);
    // Don't throw - tokens are still in memory cache
  }
}

export async function loadTokens(): Promise<TokenData | null> {
  // Return cached tokens first
  if (tokenCache) {
    return tokenCache;
  }
  
  // Try to load from file (only works locally)
  try {
    const content = await fs.readFile(TOKEN_PATH, "utf-8");
    const tokens = JSON.parse(content);
    tokenCache = tokens;
    return tokens;
  } catch (error) {
    console.log("No existing tokens found");
    return null;
  }
}

export function clearTokenCache(): void {
  tokenCache = null;
}
