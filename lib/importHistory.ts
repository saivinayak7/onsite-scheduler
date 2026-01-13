import { promises as fs } from "fs";
import path from "path";

const IMPORTS_PATH = path.join(process.cwd(), "imports.json");

export interface ImportedEvent {
  index: number;
  calendarEventId: string;
  section: string;
  startTime: string;
  endTime: string;
  location?: string;
  roomEmail?: string;
  attendeeEmails?: string[];
}

export interface RoomHoldRecord {
  eventId: string;
  roomEmail: string;
  roomName: string;
  startTime: string;
  endTime: string;
}

export interface ImportRecord {
  docId: string;
  docUrl: string;
  date: string;
  importedAt: string;
  events: ImportedEvent[];
  roomHold?: RoomHoldRecord;
}

export async function loadImportHistory(): Promise<ImportRecord[]> {
  try {
    const content = await fs.readFile(IMPORTS_PATH, "utf-8");
    return JSON.parse(content);
  } catch (error) {
    // File doesn't exist or is invalid, return empty array
    return [];
  }
}

export async function saveImportHistory(history: ImportRecord[]): Promise<void> {
  await fs.writeFile(IMPORTS_PATH, JSON.stringify(history, null, 2));
}

export async function findImportByDocId(docId: string): Promise<ImportRecord | null> {
  const history = await loadImportHistory();
  return history.find((record) => record.docId === docId) || null;
}

export async function saveImportRecord(record: ImportRecord): Promise<void> {
  const history = await loadImportHistory();

  // Remove existing record for this doc if exists
  const filteredHistory = history.filter((r) => r.docId !== record.docId);

  // Add new record
  filteredHistory.push(record);

  await saveImportHistory(filteredHistory);
  console.log(`Import record saved for doc: ${record.docId}`);
}

export async function deleteImportRecord(docId: string): Promise<void> {
  const history = await loadImportHistory();
  const filteredHistory = history.filter((r) => r.docId !== docId);
  await saveImportHistory(filteredHistory);
  console.log(`Import record deleted for doc: ${docId}`);
}

// Diff detection types
export interface EventDiff {
  updated: {
    index: number;
    eventId: string;
    changes: string[];
    oldData: ImportedEvent;
    newData: {
      section: string;
      startTime: string;
      endTime: string;
      attendeeEmails: string[];
      location: string;
    };
  }[];

  added: {
    index: number;
    data: {
      section: string;
      startTime: string;
      endTime: string;
      attendeeEmails: string[];
      location: string;
    };
  }[];

  removed: {
    index: number;
    eventId: string;
    data: ImportedEvent;
  }[];

  unchanged: {
    index: number;
    eventId: string;
    data: ImportedEvent;
  }[];
}

export interface ParsedEventData {
  index: number;
  section: string;
  startTime: string;
  endTime: string;
  attendeeEmails: string[];
  leadEmail: string | null;
  location: string;
}

export function computeDiff(
  previousImport: ImportRecord,
  currentEvents: ParsedEventData[]
): EventDiff {
  const diff: EventDiff = {
    updated: [],
    added: [],
    removed: [],
    unchanged: [],
  };

  const previousEventsByIndex = new Map<number, ImportedEvent>();
  for (const event of previousImport.events) {
    previousEventsByIndex.set(event.index, event);
  }

  const currentEventsByIndex = new Map<number, ParsedEventData>();
  for (const event of currentEvents) {
    currentEventsByIndex.set(event.index, event);
  }

  // Check for updated and unchanged events
  for (const [index, currentEvent] of currentEventsByIndex) {
    const previousEvent = previousEventsByIndex.get(index);

    if (previousEvent) {
      // Event exists in both - check for changes
      const changes: string[] = [];

      if (previousEvent.section !== currentEvent.section) {
        changes.push("title");
      }
      if (previousEvent.startTime !== currentEvent.startTime) {
        changes.push("start time");
      }
      if (previousEvent.endTime !== currentEvent.endTime) {
        changes.push("end time");
      }

      // Compare attendees
      const prevAttendees = new Set(previousEvent.attendeeEmails || []);
      const currAttendees = new Set([
        ...currentEvent.attendeeEmails,
        ...(currentEvent.leadEmail ? [currentEvent.leadEmail] : []),
      ]);

      const attendeesChanged =
        prevAttendees.size !== currAttendees.size ||
        ![...prevAttendees].every((a) => currAttendees.has(a));

      if (attendeesChanged) {
        changes.push("attendees");
      }

      if (changes.length > 0) {
        diff.updated.push({
          index,
          eventId: previousEvent.calendarEventId,
          changes,
          oldData: previousEvent,
          newData: {
            section: currentEvent.section,
            startTime: currentEvent.startTime,
            endTime: currentEvent.endTime,
            attendeeEmails: [
              ...currentEvent.attendeeEmails,
              ...(currentEvent.leadEmail ? [currentEvent.leadEmail] : []),
            ],
            location: currentEvent.location,
          },
        });
      } else {
        diff.unchanged.push({
          index,
          eventId: previousEvent.calendarEventId,
          data: previousEvent,
        });
      }
    } else {
      // New event
      diff.added.push({
        index,
        data: {
          section: currentEvent.section,
          startTime: currentEvent.startTime,
          endTime: currentEvent.endTime,
          attendeeEmails: [
            ...currentEvent.attendeeEmails,
            ...(currentEvent.leadEmail ? [currentEvent.leadEmail] : []),
          ],
          location: currentEvent.location,
        },
      });
    }
  }

  // Check for removed events
  for (const [index, previousEvent] of previousEventsByIndex) {
    if (!currentEventsByIndex.has(index)) {
      diff.removed.push({
        index,
        eventId: previousEvent.calendarEventId,
        data: previousEvent,
      });
    }
  }

  return diff;
}
