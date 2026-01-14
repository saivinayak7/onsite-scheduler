import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getAllRooms, filterRoomsByName, Room } from "@/lib/googleDirectory";

// Cache rooms for 5 minutes to avoid repeated API calls
let roomsCache: { rooms: Room[]; timestamp: number } | null = null;
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

async function getCachedRooms(tokensFromSession?: any): Promise<Room[]> {
  const now = Date.now();

  if (roomsCache && now - roomsCache.timestamp < CACHE_TTL) {
    return roomsCache.rooms;
  }

  const rooms = await getAllRooms(tokensFromSession);
  roomsCache = { rooms, timestamp: now };
  return rooms;
}

export async function GET(req: NextRequest) {
  try {
    // 1. Authenticate
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json(
        { error: "Not authenticated" },
        { status: 401 }
      );
    }

    // 2. Get query parameter
    const { searchParams } = new URL(req.url);
    const query = searchParams.get("q") || "";

    // 3. Pass tokens from session for production use
    const tokens = session.accessToken && session.refreshToken ? {
      access_token: session.accessToken,
      refresh_token: session.refreshToken,
      expires_at: session.expiresAt || 0,
    } : undefined;

    // 4. Get all rooms (cached) and filter
    const allRooms = await getCachedRooms(tokens);
    const filteredRooms = filterRoomsByName(allRooms, query);

    // 5. Return results
    return NextResponse.json({
      success: true,
      rooms: filteredRooms,
      total: filteredRooms.length,
    });

  } catch (error: unknown) {
    console.error("Error searching rooms:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";

    // Check for specific error types
    if (errorMessage.includes("admin privileges")) {
      return NextResponse.json(
        { error: errorMessage, rooms: [] },
        { status: 403 }
      );
    }

    return NextResponse.json(
      { error: "Failed to search rooms", details: errorMessage, rooms: [] },
      { status: 500 }
    );
  }
}
