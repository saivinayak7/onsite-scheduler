import { google, docs_v1 } from "googleapis";
import { loadTokens, TokenData } from "./tokenStorage";

export async function getDocsClient(tokensFromSession?: TokenData): Promise<docs_v1.Docs> {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${process.env.NEXTAUTH_URL}/api/auth/callback/google`
  );

  // Use tokens from session if provided, otherwise try loading from file (local dev)
  const tokens = tokensFromSession || await loadTokens();
  if (!tokens) {
    throw new Error("No tokens found. Please sign in first.");
  }

  oauth2Client.setCredentials({
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
  });

  return google.docs({ version: "v1", auth: oauth2Client });
}

export function extractDocumentId(url: string): string {
  // Handle various Google Docs URL formats:
  // - https://docs.google.com/document/d/{documentId}/edit
  // - https://docs.google.com/document/d/{documentId}/edit?usp=sharing
  // - https://docs.google.com/document/d/{documentId}
  const match = url.match(/\/document\/d\/([a-zA-Z0-9-_]+)/);
  if (!match) {
    throw new Error("Invalid Google Doc URL. Please provide a valid Google Docs link.");
  }
  return match[1];
}

export async function fetchDocumentContent(documentId: string, tokensFromSession?: TokenData): Promise<docs_v1.Schema$Document> {
  const docs = await getDocsClient(tokensFromSession);
  const response = await docs.documents.get({ documentId });
  return response.data;
}
