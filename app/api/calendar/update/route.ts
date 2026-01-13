import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { updateCalendarEvent } from "@/lib/googleCalendar";

interface UpdateRequest {
  eventId: string;
  summary: string;
  startDateTime: string;
  endDateTime: string;
  timeZone: string;
  attendees: string[];
  roomEmail?: string;
  description?: string;
  location?: string;
}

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
    const { updates } = body as { updates: UpdateRequest[] };

    if (!updates || !Array.isArray(updates) || updates.length === 0) {
      return NextResponse.json(
        { error: "Updates array is required" },
        { status: 400 }
      );
    }

    // 3. Process updates
    const results: {
      eventId: string;
      success: boolean;
      error?: string;
      eventLink?: string;
    }[] = [];

    for (const update of updates) {
      try {
        const event = await updateCalendarEvent(update.eventId, {
          summary: update.summary,
          startDateTime: update.startDateTime,
          endDateTime: update.endDateTime,
          timeZone: update.timeZone,
          attendees: update.attendees,
          roomEmail: update.roomEmail,
          description: update.description,
          location: update.location,
        });

        results.push({
          eventId: update.eventId,
          success: true,
          eventLink: event.htmlLink || undefined,
        });

        // Small delay between API calls
        if (updates.indexOf(update) < updates.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 150));
        }
      } catch (error) {
        results.push({
          eventId: update.eventId,
          success: false,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }

    const successCount = results.filter((r) => r.success).length;
    const failureCount = results.filter((r) => !r.success).length;

    return NextResponse.json({
      success: failureCount === 0,
      updated: successCount,
      failed: failureCount,
      results,
    });
  } catch (error: unknown) {
    console.error("Error updating calendar events:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to update events", details: errorMessage },
      { status: 500 }
    );
  }
}
