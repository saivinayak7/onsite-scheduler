import { google } from "googleapis";
import { loadTokens } from "./tokenStorage";

export async function getCalendarClient() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${process.env.NEXTAUTH_URL}/api/auth/callback/google`
  );

  const tokens = await loadTokens();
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
}

export async function createCalendarEvent(params: CreateEventParams) {
  const calendar = await getCalendarClient();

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

  // Only add attendees if there are any
  if (attendeeList.length > 0) {
    event.attendees = attendeeList;
  }

  const response = await calendar.events.insert({
    calendarId: "primary",
    requestBody: event,
    sendUpdates: attendeeList.length > 0 ? "all" : "none",
  });

  return response.data;
}
