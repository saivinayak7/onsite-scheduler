import { CreateEventParams, createCalendarEvent } from "./googleCalendar";
import { ParsedSchedule, ScheduleRow } from "./docParser";

export interface BatchEventResult {
  row: number;
  index: number;            // The actual row index (for resync tracking)
  section: string;
  success: boolean;
  eventId?: string;
  eventLink?: string;
  error?: string;
  // Additional details for transparency
  roomBooked?: string;      // Room email if booked
  roomName?: string;        // Room display name
  locationText?: string;    // Text location if no room
  attendeeCount?: number;   // Number of attendees invited
  startTime?: string;
  endTime?: string;
}

export interface BatchCreateResult {
  totalRows: number;
  successCount: number;
  failureCount: number;
  results: BatchEventResult[];
}

export function convertRowToEventParams(
  row: ScheduleRow,
  date: string,
  timeZone: string = "America/Los_Angeles",
  roomEmail?: string
): CreateEventParams {
  // Combine date with times to create ISO datetime strings
  // Format: YYYY-MM-DDTHH:MM:00
  const startDateTime = `${date}T${row.startTime}:00`;
  const endDateTime = `${date}T${row.endTime}:00`;

  // Collect all attendees: lead + applied attendees
  const attendees: string[] = [];
  if (row.leadEmail) {
    attendees.push(row.leadEmail);
  }
  attendees.push(...row.attendeeEmails);

  // Deduplicate attendees
  const uniqueAttendees = [...new Set(attendees)];

  // Build description with Lead and Key Messages
  const descriptionParts: string[] = [];

  // Add Lead name if available (use dash to avoid Google Calendar auto-bolding)
  if (row.leadName) {
    descriptionParts.push(`Lead - ${row.leadName}`);
  }

  // Add Key Messages if available
  if (row.keyMessages) {
    descriptionParts.push(row.keyMessages);
  }

  const description = descriptionParts.join("\n\n");

  return {
    summary: `[Shadow] ${row.section}`,
    startDateTime,
    endDateTime,
    timeZone,
    attendees: uniqueAttendees,
    roomEmail: roomEmail || "", // Room booking if selected
    description: description || undefined,
    // Only use location text if no room is booked
    location: roomEmail ? undefined : (row.location || undefined),
  };
}

export async function batchCreateEvents(
  schedule: ParsedSchedule,
  timeZone: string = "America/Los_Angeles",
  roomSelections: Record<number, string> = {},
  onlyIndices: number[] | null = null
): Promise<BatchCreateResult> {
  const results: BatchEventResult[] = [];
  let successCount = 0;
  let failureCount = 0;

  // Determine which indices to process
  const indicesToProcess = onlyIndices
    ? schedule.rows.map((_, i) => i).filter((i) => onlyIndices.includes(i))
    : schedule.rows.map((_, i) => i);

  // Process rows sequentially to avoid rate limiting
  for (let j = 0; j < indicesToProcess.length; j++) {
    const i = indicesToProcess[j];
    const row = schedule.rows[i];
    const rowNumber = i + 2; // +2 because row 1 is header, and we're 0-indexed

    // Get room email for this event if selected
    const roomEmail = roomSelections[i] || undefined;

    try {
      const eventParams = convertRowToEventParams(row, schedule.date, timeZone, roomEmail);
      const event = await createCalendarEvent(eventParams);

      results.push({
        row: rowNumber,
        index: i,
        section: row.section,
        success: true,
        eventId: event.id || undefined,
        eventLink: event.htmlLink || undefined,
        // Include details for transparency
        roomBooked: roomEmail || undefined,
        locationText: !roomEmail ? row.location : undefined,
        attendeeCount: eventParams.attendees.length,
        startTime: row.startTime,
        endTime: row.endTime,
      });
      successCount++;

      // Small delay between API calls to avoid rate limiting
      if (j < indicesToProcess.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    } catch (error) {
      results.push({
        row: rowNumber,
        index: i,
        section: row.section,
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      });
      failureCount++;
    }
  }

  return {
    totalRows: indicesToProcess.length,
    successCount,
    failureCount,
    results,
  };
}
