import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { createCalendarEvent, extractMeetLink } from "@/lib/googleCalendar";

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
    const {
      title,
      summary,
      startDateTime,
      endDateTime,
      timeZone,
      attendees,
      roomEmail,
      description,
      createMeetLink,
      conferenceData, // For reusing an existing Google Meet link
    } = body;

    const eventTitle = summary || title;

    // Validate required fields
    if (!eventTitle || !startDateTime || !endDateTime || !timeZone) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // Parse attendees - handle both array and comma-separated string
    let attendeeList: string[] = [];
    if (Array.isArray(attendees)) {
      attendeeList = attendees.filter(Boolean);
    } else if (typeof attendees === "string") {
      attendeeList = attendees.split(",").map((email: string) => email.trim()).filter(Boolean);
    }

    // Pass tokens from session for production use
    const tokens = session.accessToken && session.refreshToken ? {
      access_token: session.accessToken,
      refresh_token: session.refreshToken,
      expires_at: session.expiresAt || 0,
    } : undefined;

    // Create the calendar event
    const event = await createCalendarEvent({
      summary: eventTitle,
      startDateTime,
      endDateTime,
      timeZone,
      attendees: attendeeList,
      roomEmail: roomEmail || "",
      description: description || undefined,
      createMeetLink: createMeetLink || false,
      conferenceData: conferenceData || undefined, // Reuse existing Meet link if provided
      tokensFromSession: tokens,
    });

    // Extract Meet link if present
    const meetLink = extractMeetLink(event);

    return NextResponse.json({
      success: true,
      eventId: event.id,
      eventLink: event.htmlLink,
      meetLink: meetLink || undefined,
      event: {
        id: event.id,
        htmlLink: event.htmlLink,
        summary: event.summary,
        start: event.start,
        end: event.end,
        conferenceData: event.conferenceData,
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
