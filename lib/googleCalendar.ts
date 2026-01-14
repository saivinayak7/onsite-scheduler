import { google } from "googleapis";
import { loadTokens, TokenData } from "./tokenStorage";

export async function getCalendarClient(tokensFromSession?: TokenData) {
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

  return google.calendar({ version: "v3", auth: oauth2Client });
}

export interface CreateEventParams {
  summary: string;
  startDateTime: string;
  endDateTime: string;
  timeZone: string;
  attendees: string[];
  roomEmail?: string;
  description?: string;
  location?: string;
  createMeetLink?: boolean;  // If true, create a NEW Google Meet link for this event
  conferenceData?: any;      // If provided, use this existing conference data (for duplicating)
  tokensFromSession?: TokenData; // For production use
}

export async function createCalendarEvent(params: CreateEventParams) {
  const calendar = await getCalendarClient(params.tokensFromSession);

  const attendeeList = params.attendees
    .filter((email) => email.trim())
    .map((email) => ({ email: email.trim() }));

  if (params.roomEmail && params.roomEmail.trim()) {
    attendeeList.push({
      email: params.roomEmail.trim(),
    });
  }

  // Convert datetime-local format to ISO 8601
  // Input: "2024-01-07T14:30" -> Output: "2024-01-07T14:30:00"
  const startISO = params.startDateTime.includes(":")
    ? params.startDateTime.length === 16
      ? `${params.startDateTime}:00`
      : params.startDateTime
    : params.startDateTime;

  const endISO = params.endDateTime.includes(":")
    ? params.endDateTime.length === 16
      ? `${params.endDateTime}:00`
      : params.endDateTime
    : params.endDateTime;

  const event: any = {
    summary: params.summary,
    start: {
      dateTime: startISO,
      timeZone: params.timeZone,
    },
    end: {
      dateTime: endISO,
      timeZone: params.timeZone,
    },
  };

  if (params.description) {
    event.description = params.description;
  }

  if (params.location) {
    event.location = params.location;
  }

  // Only add attendees if there are any
  if (attendeeList.length > 0) {
    event.attendees = attendeeList;
  }

  // Add Google Meet conference data
  if (params.conferenceData) {
    // Use existing conference data (for duplicating events with same Meet link)
    event.conferenceData = params.conferenceData;
  } else if (params.createMeetLink) {
    // Create a NEW Google Meet link
    event.conferenceData = {
      createRequest: {
        requestId: `meet-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        conferenceSolutionKey: {
          type: "hangoutsMeet",
        },
      },
    };
  }

  const response = await calendar.events.insert({
    calendarId: "primary",
    requestBody: event,
    sendUpdates: attendeeList.length > 0 ? "all" : "none",
    conferenceDataVersion: (params.createMeetLink || params.conferenceData) ? 1 : undefined,
  });

  return response.data;
}

export async function updateCalendarEvent(
  eventId: string,
  params: CreateEventParams
) {
  const calendar = await getCalendarClient();

  const attendeeList = params.attendees
    .filter((email) => email.trim())
    .map((email) => ({ email: email.trim() }));

  if (params.roomEmail && params.roomEmail.trim()) {
    attendeeList.push({
      email: params.roomEmail.trim(),
    });
  }

  const startISO = params.startDateTime.includes(":")
    ? params.startDateTime.length === 16
      ? `${params.startDateTime}:00`
      : params.startDateTime
    : params.startDateTime;

  const endISO = params.endDateTime.includes(":")
    ? params.endDateTime.length === 16
      ? `${params.endDateTime}:00`
      : params.endDateTime
    : params.endDateTime;

  const event: any = {
    summary: params.summary,
    start: {
      dateTime: startISO,
      timeZone: params.timeZone,
    },
    end: {
      dateTime: endISO,
      timeZone: params.timeZone,
    },
  };

  if (params.description) {
    event.description = params.description;
  }

  if (params.location) {
    event.location = params.location;
  }

  if (attendeeList.length > 0) {
    event.attendees = attendeeList;
  }

  const response = await calendar.events.update({
    calendarId: "primary",
    eventId,
    requestBody: event,
    sendUpdates: attendeeList.length > 0 ? "all" : "none",
  });

  return response.data;
}

export async function deleteCalendarEvent(eventId: string) {
  const calendar = await getCalendarClient();

  await calendar.events.delete({
    calendarId: "primary",
    eventId,
    sendUpdates: "all",
  });
}

// Helper to extract Google Meet link from event response
export function extractMeetLink(event: any): string | null {
  if (event.conferenceData?.entryPoints) {
    const videoEntry = event.conferenceData.entryPoints.find(
      (ep: any) => ep.entryPointType === "video"
    );
    if (videoEntry?.uri) {
      return videoEntry.uri;
    }
  }
  return null;
}
