import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { createCalendarEvent } from "@/lib/googleCalendar";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json(
        { error: "Not authenticated" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { title, startDateTime, endDateTime, timeZone, attendees, roomEmail } = body;

    // Validate required fields
    if (!title || !startDateTime || !endDateTime || !timeZone) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // Parse attendees (comma-separated string to array)
    const attendeeList = attendees
      ? attendees.split(",").map((email: string) => email.trim()).filter(Boolean)
      : [];

    // Create the calendar event
    const event = await createCalendarEvent({
      summary: title,
      startDateTime,
      endDateTime,
      timeZone,
      attendees: attendeeList,
      roomEmail: roomEmail || "",
    });

    return NextResponse.json({
      success: true,
      event: {
        id: event.id,
        htmlLink: event.htmlLink,
        summary: event.summary,
        start: event.start,
        end: event.end,
      },
    });
  } catch (error: unknown) {
    console.error("Error creating calendar event:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to create calendar event", details: errorMessage },
      { status: 500 }
    );
  }
}
