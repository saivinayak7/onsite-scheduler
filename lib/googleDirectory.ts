import { google, admin_directory_v1 } from "googleapis";
import { loadTokens, TokenData } from "./tokenStorage";

export interface Room {
  resourceId: string;
  resourceName: string;
  resourceEmail: string;
  buildingId?: string;
  capacity?: number;
  floorName?: string;
  description?: string;
}

export async function getDirectoryClient(tokensFromSession?: TokenData): Promise<admin_directory_v1.Admin> {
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

  return google.admin({ version: "directory_v1", auth: oauth2Client });
}

export async function searchRooms(query: string, tokensFromSession?: TokenData): Promise<Room[]> {
  const admin = await getDirectoryClient(tokensFromSession);

  // Get the customer ID (use 'my_customer' for the authenticated user's domain)
  const customer = "my_customer";

  try {
    const response = await admin.resources.calendars.list({
      customer,
      maxResults: 50,
      query: query ? `name:${query}*` : undefined,
    });

    const resources = response.data.items || [];

    return resources.map((resource) => ({
      resourceId: resource.resourceId || "",
      resourceName: resource.resourceName || "",
      resourceEmail: resource.resourceEmail || "",
      buildingId: resource.buildingId || undefined,
      capacity: resource.capacity || undefined,
      floorName: resource.floorName || undefined,
      description: resource.resourceDescription || undefined,
    }));
  } catch (error: any) {
    // Handle common errors
    if (error?.code === 403) {
      throw new Error(
        "Access denied. You need Google Workspace admin privileges to search rooms."
      );
    }
    if (error?.code === 404) {
      throw new Error("Directory API not available for this account.");
    }
    throw error;
  }
}

export async function getAllRooms(tokensFromSession?: TokenData): Promise<Room[]> {
  const admin = await getDirectoryClient(tokensFromSession);
  const customer = "my_customer";

  try {
    const rooms: Room[] = [];
    let pageToken: string | undefined;

    do {
      const response = await admin.resources.calendars.list({
        customer,
        maxResults: 100,
        pageToken,
      });

      const resources = response.data.items || [];
      rooms.push(
        ...resources.map((resource) => ({
          resourceId: resource.resourceId || "",
          resourceName: resource.resourceName || "",
          resourceEmail: resource.resourceEmail || "",
          buildingId: resource.buildingId || undefined,
          capacity: resource.capacity || undefined,
          floorName: resource.floorName || undefined,
          description: resource.resourceDescription || undefined,
        }))
      );

      pageToken = response.data.nextPageToken || undefined;
    } while (pageToken);

    return rooms;
  } catch (error: any) {
    if (error?.code === 403) {
      throw new Error(
        "Access denied. You need Google Workspace admin privileges to list rooms."
      );
    }
    throw error;
  }
}

// Fuzzy search rooms by name (client-side filtering)
export function filterRoomsByName(rooms: Room[], query: string): Room[] {
  if (!query) return rooms;

  const lowerQuery = query.toLowerCase();
  return rooms.filter(
    (room) =>
      room.resourceName.toLowerCase().includes(lowerQuery) ||
      room.description?.toLowerCase().includes(lowerQuery) ||
      room.buildingId?.toLowerCase().includes(lowerQuery)
  );
}
