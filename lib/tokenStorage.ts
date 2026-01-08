import { promises as fs } from "fs";
import path from "path";

const TOKEN_PATH = path.join(process.cwd(), "token.json");

export interface TokenData {
  access_token: string;
  refresh_token: string;
  expires_at: number;
}

export async function saveTokens(tokens: TokenData): Promise<void> {
  try {
    await fs.writeFile(TOKEN_PATH, JSON.stringify(tokens, null, 2));
    console.log("Tokens saved to token.json");
  } catch (error) {
    console.error("Error saving tokens:", error);
  }
}

export async function loadTokens(): Promise<TokenData | null> {
  try {
    const content = await fs.readFile(TOKEN_PATH, "utf-8");
    return JSON.parse(content);
  } catch (error) {
    console.log("No existing tokens found");
    return null;
  }
}
