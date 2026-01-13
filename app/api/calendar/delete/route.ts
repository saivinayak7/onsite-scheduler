import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { deleteCalendarEvent } from "@/lib/googleCalendar";

export async function POST(req: NextRequest) {
  try {
    // 1. Authenticate
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json(
        { error: "Not authenticated" },
        { status: 401 }
      );
    }

    // 2. Parse request body
    const body = await req.json();
    const { eventIds } = body as { eventIds: string[] };

    if (!eventIds || !Array.isArray(eventIds) || eventIds.length === 0) {
      return NextResponse.json(
        { error: "eventIds array is required" },
        { status: 400 }
      );
    }

    // 3. Process deletions
    const results: {
      eventId: string;
      success: boolean;
      error?: string;
    }[] = [];

    for (const eventId of eventIds) {
      try {
        await deleteCalendarEvent(eventId);
        results.push({
          eventId,
          success: true,
        });

        // Small delay between API calls
        if (eventIds.indexOf(eventId) < eventIds.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 150));
        }
      } catch (error) {
        results.push({
          eventId,
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    const successCount = results.filter((r) => r.success).length;
    const failureCount = results.filter((r) => !r.success).length;

    return NextResponse.json({
      success: failureCount === 0,
      deleted: successCount,
      failed: failureCount,
      results,
    });
  } catch (error: unknown) {
    console.error("Error deleting calendar events:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to delete events", details: errorMessage },
      { status: 500 }
    );
  }
}
