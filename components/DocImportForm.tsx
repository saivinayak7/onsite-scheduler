"use client";

import { useState, useEffect, useCallback } from "react";

interface Room {
  resourceId: string;
  resourceName: string;
  resourceEmail: string;
  buildingId?: string;
  capacity?: number;
  floorName?: string;
}

interface ParsedEvent {
  index: number;
  location: string;
  startTime: string;
  endTime: string;
  section: string;
  leadEmail: string | null;
  attendeeEmails: string[];
  keyMessages: string;
}

interface PreviewResult {
  success: boolean;
  date?: string;
  events?: ParsedEvent[];
  parsingWarnings?: string[];
  error?: string;
}

interface EventResult {
  row: number;
  index: number;
  section: string;
  success: boolean;
  eventId?: string;
  eventLink?: string;
  error?: string;
  roomBooked?: string;
  roomName?: string;
  locationText?: string;
  attendeeCount?: number;
  startTime?: string;
  endTime?: string;
}

interface ImportResult {
  success: boolean;
  date?: string;
  totalEvents?: number;
  created?: number;
  failed?: number;
  results?: EventResult[];
  error?: string;
}

// Import history types
interface ImportedEvent {
  index: number;
  calendarEventId: string;
  section: string;
  startTime: string;
  endTime: string;
  location?: string;
  roomEmail?: string;
  attendeeEmails?: string[];
}

interface RoomHoldRecord {
  eventId: string;
  roomEmail: string;
  roomName: string;
  startTime: string;
  endTime: string;
}

interface ImportRecord {
  docId: string;
  docUrl: string;
  date: string;
  importedAt: string;
  events: ImportedEvent[];
  roomHold?: RoomHoldRecord;
}

interface DiffEvent {
  index: number;
  eventId?: string;
  changes?: string[];
  oldData?: ImportedEvent;
  newData?: {
    section: string;
    startTime: string;
    endTime: string;
    attendeeEmails: string[];
    location: string;
  };
  data?: ImportedEvent | {
    section: string;
    startTime: string;
    endTime: string;
    attendeeEmails: string[];
    location: string;
  };
}

interface EventDiff {
  updated: DiffEvent[];
  added: DiffEvent[];
  removed: DiffEvent[];
  unchanged: DiffEvent[];
}

type Step = "input" | "resync-choice" | "room-hold" | "preview" | "diff-view" | "results";

export default function DocImportForm() {
  const [step, setStep] = useState<Step>("input");
  const [documentUrl, setDocumentUrl] = useState("");
  const [loading, setLoading] = useState(false);

  // Preview state
  const [previewData, setPreviewData] = useState<PreviewResult | null>(null);

  // Room hold state
  const [useRoomHold, setUseRoomHold] = useState<boolean | null>(null);
  const [roomHoldRoom, setRoomHoldRoom] = useState<Room | null>(null);
  const [roomHoldSearchQuery, setRoomHoldSearchQuery] = useState("");
  const [roomHoldCreated, setRoomHoldCreated] = useState<{
    eventId: string;
    eventLink: string;
    roomName: string;
    roomEmail: string;
    startTime: string;
    endTime: string;
  } | null>(null);
  const [keepExistingRoomHold, setKeepExistingRoomHold] = useState(true);

  // Room selection state (for individual events)
  const [roomSelections, setRoomSelections] = useState<Record<number, string>>({});
  const [roomNames, setRoomNames] = useState<Record<number, string>>({});
  const [roomSearchQuery, setRoomSearchQuery] = useState<Record<number, string>>({});
  const [roomSearchResults, setRoomSearchResults] = useState<Room[]>([]);
  const [searchingRooms, setSearchingRooms] = useState(false);
  const [activeRoomSearch, setActiveRoomSearch] = useState<number | null>(null);

  // Import result state
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  // Resync state
  const [previousImport, setPreviousImport] = useState<ImportRecord | null>(null);
  const [resyncMode, setResyncMode] = useState<"update" | "fresh" | null>(null);
  const [eventDiff, setEventDiff] = useState<EventDiff | null>(null);
  const [deleteRemovedEvents, setDeleteRemovedEvents] = useState<Record<number, boolean>>({});
  const [updateRoomHoldTimes, setUpdateRoomHoldTimes] = useState(false);
  const [resyncResults, setResyncResults] = useState<{
    updated: number;
    created: number;
    deleted: number;
    failed: number;
    roomHoldUpdated?: boolean;
  } | null>(null);

  // Debounced room search
  const searchRooms = useCallback(async (query: string) => {
    if (!query || query.length < 2) {
      setRoomSearchResults([]);
      return;
    }

    setSearchingRooms(true);
    try {
      const response = await fetch(`/api/rooms/search?q=${encodeURIComponent(query)}`);
      const data = await response.json();
      if (data.success) {
        setRoomSearchResults(data.rooms || []);
      } else {
        setRoomSearchResults([]);
      }
    } catch (error) {
      console.error("Error searching rooms:", error);
      setRoomSearchResults([]);
    } finally {
      setSearchingRooms(false);
    }
  }, []);

  // Debounce room search
  useEffect(() => {
    if (activeRoomSearch === null) return;

    const query = roomSearchQuery[activeRoomSearch] || "";
    const timer = setTimeout(() => {
      searchRooms(query);
    }, 300);

    return () => clearTimeout(timer);
  }, [roomSearchQuery, activeRoomSearch, searchRooms]);

  // Extract document ID from URL
  const extractDocumentId = (url: string): string | null => {
    const match = url.match(/\/document\/d\/([a-zA-Z0-9-_]+)/);
    return match ? match[1] : null;
  };

  // Check for previous import
  const checkPreviousImport = async (docId: string): Promise<ImportRecord | null> => {
    try {
      const response = await fetch(`/api/docs/history?docId=${encodeURIComponent(docId)}`);
      const data = await response.json();
      if (data.found && data.record) {
        return data.record;
      }
      return null;
    } catch (error) {
      console.error("Error checking import history:", error);
      return null;
    }
  };

  // Compute diff between previous import and current events
  const computeLocalDiff = (previous: ImportRecord, current: ParsedEvent[]): EventDiff => {
    const diff: EventDiff = {
      updated: [],
      added: [],
      removed: [],
      unchanged: [],
    };

    // Debug logging
    console.log("=== DIFF COMPUTATION DEBUG ===");
    console.log("Previous events:", previous.events);
    console.log("Current events:", current);

    const previousEventsByIndex = new Map<number, ImportedEvent>();
    for (const event of previous.events) {
      previousEventsByIndex.set(event.index, event);
    }

    const currentEventsByIndex = new Map<number, ParsedEvent>();
    for (const event of current) {
      currentEventsByIndex.set(event.index, event);
    }

    // Check for updated and unchanged events
    for (const [index, currentEvent] of currentEventsByIndex) {
      const previousEvent = previousEventsByIndex.get(index);

      if (previousEvent) {
        const changes: string[] = [];

        // Debug: Compare each field
        console.log(`Event ${index} comparison:`);
        console.log(`  section: "${previousEvent.section}" vs "${currentEvent.section}" -> ${previousEvent.section !== currentEvent.section ? "CHANGED" : "same"}`);
        console.log(`  startTime: "${previousEvent.startTime}" vs "${currentEvent.startTime}" -> ${previousEvent.startTime !== currentEvent.startTime ? "CHANGED" : "same"}`);
        console.log(`  endTime: "${previousEvent.endTime}" vs "${currentEvent.endTime}" -> ${previousEvent.endTime !== currentEvent.endTime ? "CHANGED" : "same"}`);
        console.log(`  location: "${previousEvent.location}" vs "${currentEvent.location}" -> ${(previousEvent.location || "") !== (currentEvent.location || "") ? "CHANGED" : "same"}`);

        if (previousEvent.section !== currentEvent.section) {
          changes.push("title");
        }
        if (previousEvent.startTime !== currentEvent.startTime) {
          changes.push("start time");
        }
        if (previousEvent.endTime !== currentEvent.endTime) {
          changes.push("end time");
        }
        if ((previousEvent.location || "") !== (currentEvent.location || "")) {
          changes.push("location");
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
  };

  const handlePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setPreviewData(null);
    setPreviousImport(null);
    setResyncMode(null);
    setEventDiff(null);

    try {
      // First, check if this doc was previously imported
      const docId = extractDocumentId(documentUrl);
      let prevImport: ImportRecord | null = null;
      if (docId) {
        prevImport = await checkPreviousImport(docId);
        if (prevImport) {
          setPreviousImport(prevImport);
        }
      }

      // Fetch preview data
      const response = await fetch("/api/docs/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentUrl }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setPreviewData(data);

        // Initialize room search queries with location text
        const initialQueries: Record<number, string> = {};
        data.events?.forEach((event: ParsedEvent) => {
          if (event.location) {
            initialQueries[event.index] = event.location;
          }
        });
        setRoomSearchQuery(initialQueries);

        // If previously imported, show resync choice
        // Otherwise, show room hold option first
        if (prevImport) {
          setStep("resync-choice");
        } else {
          setStep("room-hold");
        }
      } else {
        setPreviewData({
          success: false,
          error: data.error || "Failed to preview document",
        });
      }
    } catch (error) {
      setPreviewData({
        success: false,
        error: "An error occurred while previewing the document",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResyncChoice = (mode: "update" | "fresh") => {
    setResyncMode(mode);
    if (mode === "fresh") {
      // For fresh imports, show room hold option first
      setStep("room-hold");
    } else if (mode === "update" && previousImport && previewData?.events) {
      // Compute diff
      const diff = computeLocalDiff(previousImport, previewData.events);
      setEventDiff(diff);

      // Initialize delete checkboxes (default to false)
      const deleteSelections: Record<number, boolean> = {};
      diff.removed.forEach((event) => {
        deleteSelections[event.index] = false;
      });
      setDeleteRemovedEvents(deleteSelections);

      setStep("diff-view");
    }
  };

  const handleImport = async () => {
    setLoading(true);
    setImportResult(null);

    try {
      // Handle existing room hold deletion if needed
      if (previousImport?.roomHold && !keepExistingRoomHold && !roomHoldCreated) {
        try {
          await fetch("/api/calendar/delete", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ eventIds: [previousImport.roomHold.eventId] }),
          });
          console.log("Deleted existing room hold");
        } catch (err) {
          console.error("Failed to delete existing room hold:", err);
        }
      }

      // Determine room hold info to save
      let roomHoldToSave = null;
      if (roomHoldCreated) {
        // New room hold was created
        roomHoldToSave = {
          eventId: roomHoldCreated.eventId,
          roomEmail: roomHoldCreated.roomEmail,
          roomName: roomHoldCreated.roomName,
          startTime: roomHoldCreated.startTime,
          endTime: roomHoldCreated.endTime,
        };
      } else if (previousImport?.roomHold && keepExistingRoomHold) {
        // Keep existing room hold
        roomHoldToSave = previousImport.roomHold;
      }

      const response = await fetch("/api/docs/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentUrl,
          timeZone: "America/Los_Angeles",
          roomSelections,
          roomHold: roomHoldToSave,
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setImportResult(data);
        setStep("results");
      } else {
        setImportResult({
          success: false,
          error: data.error || "Failed to create events",
        });
        setStep("results");
      }
    } catch (error) {
      setImportResult({
        success: false,
        error: "An error occurred while creating events",
      });
      setStep("results");
    } finally {
      setLoading(false);
    }
  };

  const handleApplyChanges = async () => {
    if (!eventDiff || !previewData?.date) return;

    setLoading(true);
    setResyncResults(null);

    const results = {
      updated: 0,
      created: 0,
      deleted: 0,
      failed: 0,
      roomHoldUpdated: false,
    };

    try {
      // 0. Handle room hold update if needed
      let updatedRoomHold = previousImport?.roomHold || null;

      if (updateRoomHoldTimes && previousImport?.roomHold) {
        const expectedHoldTimes = calculateRoomHoldTimes();
        if (expectedHoldTimes) {
          // Delete old room hold
          try {
            await fetch("/api/calendar/delete", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ eventIds: [previousImport.roomHold.eventId] }),
            });
            console.log("Deleted old room hold for update");
          } catch (err) {
            console.error("Failed to delete old room hold:", err);
          }

          // Create new room hold with updated times
          try {
            const createHoldResponse = await fetch("/api/calendar/create", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                summary: "[Shadow] Room Hold",
                startDateTime: `${previewData.date}T${expectedHoldTimes.startTime}:00`,
                endDateTime: `${previewData.date}T${expectedHoldTimes.endTime}:00`,
                timeZone: "America/Los_Angeles",
                attendees: [],
                roomEmail: previousImport.roomHold.roomEmail,
                description: "Room hold for onsite visit",
                createMeetLink: true,
              }),
            });

            const holdData = await createHoldResponse.json();
            if (holdData.success) {
              updatedRoomHold = {
                eventId: holdData.eventId,
                roomEmail: previousImport.roomHold.roomEmail,
                roomName: previousImport.roomHold.roomName,
                startTime: expectedHoldTimes.startTime,
                endTime: expectedHoldTimes.endTime,
              };
              console.log("Created updated room hold:", updatedRoomHold);
              results.roomHoldUpdated = true;
            }
          } catch (err) {
            console.error("Failed to create updated room hold:", err);
            results.failed += 1;
          }
        }
      }

      // 1. Delete old events that have changes (we'll recreate them with new data)
      const updatedEventIds = eventDiff.updated
        .map((event) => event.eventId!)
        .filter(Boolean);

      if (updatedEventIds.length > 0) {
        const deleteUpdatedResponse = await fetch("/api/calendar/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventIds: updatedEventIds }),
        });

        const deleteUpdatedData = await deleteUpdatedResponse.json();
        if (!deleteUpdatedData.success) {
          results.failed += deleteUpdatedData.failed || 0;
        }
      }

      // 2. Create new events for both updated and added indices
      const indicesToCreate = [
        ...eventDiff.updated.map((e) => e.index),
        ...eventDiff.added.map((e) => e.index),
      ];

      if (indicesToCreate.length > 0) {
        const createRoomSelections: Record<number, string> = {};
        for (const index of indicesToCreate) {
          if (roomSelections[index]) {
            createRoomSelections[index] = roomSelections[index];
          }
        }

        const createResponse = await fetch("/api/docs/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentUrl,
            timeZone: "America/Los_Angeles",
            roomSelections: createRoomSelections,
            onlyIndices: indicesToCreate,
            roomHold: updatedRoomHold,
          }),
        });

        const createData = await createResponse.json();
        if (createData.success) {
          // Count updated vs newly added
          results.updated = eventDiff.updated.length;
          results.created = eventDiff.added.length;
        }
        results.failed += createData.failed || 0;
      } else if (updatedRoomHold !== previousImport?.roomHold) {
        // No events to create, but room hold was updated - still need to save history
        // This handles the case where only room hold times changed
        const saveResponse = await fetch("/api/docs/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentUrl,
            timeZone: "America/Los_Angeles",
            roomSelections: {},
            onlyIndices: [], // No events to create
            roomHold: updatedRoomHold,
          }),
        });
        await saveResponse.json();
      }

      // 3. Delete removed events (if user opted in)
      const eventsToDelete = eventDiff.removed
        .filter((event) => deleteRemovedEvents[event.index])
        .map((event) => event.eventId!)
        .filter(Boolean);

      if (eventsToDelete.length > 0) {
        const deleteResponse = await fetch("/api/calendar/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ eventIds: eventsToDelete }),
        });

        const deleteData = await deleteResponse.json();
        if (deleteData.success) {
          results.deleted = deleteData.deleted || 0;
        }
        results.failed += deleteData.failed || 0;
      }

      setResyncResults(results);
      setStep("results");
    } catch (error) {
      console.error("Error applying changes:", error);
      setResyncResults({
        ...results,
        failed: results.failed + 1,
      });
      setStep("results");
    } finally {
      setLoading(false);
    }
  };

  const handleRoomSelect = (eventIndex: number, room: Room) => {
    setRoomSelections((prev) => ({
      ...prev,
      [eventIndex]: room.resourceEmail,
    }));
    setRoomNames((prev) => ({
      ...prev,
      [eventIndex]: room.resourceName,
    }));
    setRoomSearchQuery((prev) => ({
      ...prev,
      [eventIndex]: room.resourceName,
    }));
    setActiveRoomSearch(null);
    setRoomSearchResults([]);
  };

  const handleClearRoom = (eventIndex: number) => {
    setRoomSelections((prev) => {
      const updated = { ...prev };
      delete updated[eventIndex];
      return updated;
    });
    setRoomNames((prev) => {
      const updated = { ...prev };
      delete updated[eventIndex];
      return updated;
    });
    setRoomSearchQuery((prev) => ({
      ...prev,
      [eventIndex]: previewData?.events?.find((e) => e.index === eventIndex)?.location || "",
    }));
  };

  const handleReset = () => {
    setStep("input");
    setDocumentUrl("");
    setPreviewData(null);
    setUseRoomHold(null);
    setRoomHoldRoom(null);
    setRoomHoldSearchQuery("");
    setRoomHoldCreated(null);
    setKeepExistingRoomHold(true);
    setUpdateRoomHoldTimes(false);
    setRoomSelections({});
    setRoomNames({});
    setRoomSearchQuery({});
    setRoomSearchResults([]);
    setImportResult(null);
    setPreviousImport(null);
    setResyncMode(null);
    setEventDiff(null);
    setDeleteRemovedEvents({});
    setResyncResults(null);
  };

  const getRoomDisplayName = (eventIndex: number): string | null => {
    const email = roomSelections[eventIndex];
    if (!email) return null;
    return roomSearchQuery[eventIndex] || email;
  };

  const formatDate = (isoString: string): string => {
    const date = new Date(isoString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  // Calculate room hold times (30 min before first event, 30 min after last event)
  const calculateRoomHoldTimes = (): { startTime: string; endTime: string } | null => {
    if (!previewData?.events || previewData.events.length === 0) return null;

    const events = previewData.events;
    const sortedByStart = [...events].sort((a, b) => a.startTime.localeCompare(b.startTime));
    const sortedByEnd = [...events].sort((a, b) => b.endTime.localeCompare(a.endTime));

    const firstStartTime = sortedByStart[0].startTime;
    const lastEndTime = sortedByEnd[0].endTime;

    // Parse times and subtract/add 30 minutes
    const [startHour, startMin] = firstStartTime.split(":").map(Number);
    const [endHour, endMin] = lastEndTime.split(":").map(Number);

    let holdStartHour = startHour;
    let holdStartMin = startMin - 30;
    if (holdStartMin < 0) {
      holdStartMin += 60;
      holdStartHour -= 1;
    }

    let holdEndHour = endHour;
    let holdEndMin = endMin + 30;
    if (holdEndMin >= 60) {
      holdEndMin -= 60;
      holdEndHour += 1;
    }

    const formatTime = (h: number, m: number) =>
      `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;

    return {
      startTime: formatTime(holdStartHour, holdStartMin),
      endTime: formatTime(holdEndHour, holdEndMin),
    };
  };

  // Search rooms for room hold
  const searchRoomsForHold = async (query: string) => {
    if (!query || query.length < 2) {
      setRoomSearchResults([]);
      return;
    }

    setSearchingRooms(true);
    try {
      const response = await fetch(`/api/rooms/search?q=${encodeURIComponent(query)}`);
      const data = await response.json();
      if (data.success) {
        setRoomSearchResults(data.rooms || []);
      } else {
        setRoomSearchResults([]);
      }
    } catch (error) {
      console.error("Error searching rooms:", error);
      setRoomSearchResults([]);
    } finally {
      setSearchingRooms(false);
    }
  };

  // Debounce room hold search
  useEffect(() => {
    if (step !== "room-hold" || !roomHoldSearchQuery) return;

    const timer = setTimeout(() => {
      searchRoomsForHold(roomHoldSearchQuery);
    }, 300);

    return () => clearTimeout(timer);
  }, [roomHoldSearchQuery, step]);

  // Create room hold event
  const createRoomHold = async () => {
    if (!roomHoldRoom || !previewData?.date) return;

    const holdTimes = calculateRoomHoldTimes();
    if (!holdTimes) return;

    setLoading(true);
    try {
      // If there's an existing room hold, delete it first
      if (previousImport?.roomHold?.eventId) {
        try {
          await fetch("/api/calendar/delete", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ eventIds: [previousImport.roomHold.eventId] }),
          });
          console.log("Deleted existing room hold:", previousImport.roomHold.eventId);
        } catch (err) {
          console.error("Failed to delete existing room hold:", err);
          // Continue anyway - the old event might have been manually deleted
        }
      }

      const response = await fetch("/api/calendar/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: "[Shadow] Room Hold",
          startDateTime: `${previewData.date}T${holdTimes.startTime}:00`,
          endDateTime: `${previewData.date}T${holdTimes.endTime}:00`,
          timeZone: "America/Los_Angeles",
          attendees: [],
          roomEmail: roomHoldRoom.resourceEmail,
          description: "Room hold for onsite visit",
          createMeetLink: true,
        }),
      });

      const data = await response.json();
      if (data.success) {
        setRoomHoldCreated({
          eventId: data.eventId,
          eventLink: data.eventLink,
          roomName: roomHoldRoom.resourceName,
          roomEmail: roomHoldRoom.resourceEmail,
          startTime: holdTimes.startTime,
          endTime: holdTimes.endTime,
        });
        setKeepExistingRoomHold(false); // We've replaced it
        // Stay on this step so user can still edit individual rooms
      } else {
        alert(`Failed to create room hold: ${data.error}`);
      }
    } catch (error) {
      console.error("Error creating room hold:", error);
      alert("Failed to create room hold");
    } finally {
      setLoading(false);
    }
  };

  // Step 1: URL Input
  if (step === "input") {
    return (
      <div className="max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-md">
        <h2 className="text-2xl font-bold mb-2 text-gray-800">
          Import Schedule from Google Doc
        </h2>
        <p className="text-gray-600 mb-6 text-sm">
          Paste a Google Doc URL containing a schedule table. The document title
          should include the date in YYYY/MM/DD format.
        </p>

        <form onSubmit={handlePreview} className="space-y-4">
          <div>
            <label
              htmlFor="documentUrl"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Google Doc URL *
            </label>
            <input
              type="url"
              id="documentUrl"
              value={documentUrl}
              onChange={(e) => setDocumentUrl(e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900"
              placeholder="https://docs.google.com/document/d/..."
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? "Loading Preview..." : "Preview Schedule"}
          </button>
        </form>

        {previewData && !previewData.success && (
          <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-md">
            <p className="font-medium text-red-800">{previewData.error}</p>
          </div>
        )}
      </div>
    );
  }

  // Step 1.5: Resync Choice
  if (step === "resync-choice" && previousImport) {
    return (
      <div className="max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-md">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-2xl font-bold text-gray-800">Previously Imported</h2>
          <button
            onClick={handleReset}
            className="text-gray-600 hover:text-gray-800 text-sm"
          >
            ← Back
          </button>
        </div>

        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-md">
          <p className="text-blue-800 font-medium">This document was previously imported</p>
          <p className="text-sm text-blue-700 mt-1">
            Last import: {formatDate(previousImport.importedAt)}
          </p>
          <p className="text-sm text-blue-700">
            {previousImport.events.length} events created for {previousImport.date}
          </p>
          {previousImport.roomHold && (
            <p className="text-sm text-blue-700 mt-1">
              Room hold: {previousImport.roomHold.roomName} ({previousImport.roomHold.startTime} - {previousImport.roomHold.endTime})
            </p>
          )}
        </div>

        <div className="space-y-3">
          <button
            onClick={() => handleResyncChoice("update")}
            className="w-full p-4 border-2 border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50 transition-colors text-left"
          >
            <div className="font-medium text-gray-800">Update existing events (resync)</div>
            <p className="text-sm text-gray-600 mt-1">
              Compare with the original import and update changed events, create new ones,
              and optionally delete removed events.
            </p>
          </button>

          <button
            onClick={() => handleResyncChoice("fresh")}
            className="w-full p-4 border-2 border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50 transition-colors text-left"
          >
            <div className="font-medium text-gray-800">Create new events (fresh import)</div>
            <p className="text-sm text-gray-600 mt-1">
              Ignore the previous import and create all events as new.
              Previous events will remain in your calendar.
            </p>
          </button>
        </div>
      </div>
    );
  }

  // Step 1.6: Room Selection (Room Hold + Individual Rooms)
  if (step === "room-hold" && previewData?.success) {
    const holdTimes = calculateRoomHoldTimes();
    const firstEvent = previewData.events?.[0];
    const lastEvent = previewData.events?.[previewData.events.length - 1];

    return (
      <div className="max-w-3xl mx-auto p-6 bg-white rounded-lg shadow-md">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">Room Selection</h2>
            <p className="text-gray-600 text-sm">
              Date: <span className="font-medium">{previewData.date}</span> |{" "}
              {previewData.events?.length} events
            </p>
          </div>
          <button
            onClick={() => {
              if (previousImport) {
                setStep("resync-choice");
              } else {
                handleReset();
              }
            }}
            className="text-gray-600 hover:text-gray-800 text-sm"
          >
            ← Back
          </button>
        </div>

        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-md">
          <p className="text-blue-800 font-medium">Schedule Overview</p>
          <p className="text-sm text-blue-700 mt-1">
            First event: {firstEvent?.section} at {firstEvent?.startTime}
          </p>
          <p className="text-sm text-blue-700">
            Last event: {lastEvent?.section} ends at {lastEvent?.endTime}
          </p>
          {holdTimes && (
            <p className="text-sm text-blue-700 mt-2 font-medium">
              Room hold: {holdTimes.startTime} - {holdTimes.endTime} (±30 min buffer)
            </p>
          )}
        </div>

        {/* Room Hold Section */}
        <div className="mb-6 p-4 border border-gray-200 rounded-md">
          <h3 className="font-medium text-gray-800 mb-2">
            Room Hold (Optional)
          </h3>
          <p className="text-sm text-gray-600 mb-4">
            Reserve a large conference room for the full onsite visit duration.
          </p>

          {/* Show existing room hold from previous import */}
          {previousImport?.roomHold && !roomHoldCreated && (
            <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-md">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-yellow-800 font-medium">Existing Room Hold</p>
                  <p className="text-sm text-yellow-700">
                    {previousImport.roomHold.roomName}: {previousImport.roomHold.startTime} - {previousImport.roomHold.endTime}
                  </p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepExistingRoomHold}
                    onChange={(e) => setKeepExistingRoomHold(e.target.checked)}
                    className="w-4 h-4 text-yellow-600 border-gray-300 rounded focus:ring-yellow-500"
                  />
                  <span className="text-sm text-yellow-700">Keep</span>
                </label>
              </div>
              {!keepExistingRoomHold && (
                <p className="text-xs text-yellow-600 mt-2">
                  This room hold will be deleted. You can create a new one below.
                </p>
              )}
            </div>
          )}

          {roomHoldCreated ? (
            <div className="p-3 bg-green-50 border border-green-200 rounded-md">
              <p className="text-green-800 font-medium">Room hold created!</p>
              <p className="text-sm text-green-700">
                {roomHoldCreated.roomName}: {roomHoldCreated.startTime} - {roomHoldCreated.endTime}
              </p>
            </div>
          ) : (
            <div className="relative">
              <input
                type="text"
                value={roomHoldSearchQuery}
                onChange={(e) => {
                  setRoomHoldSearchQuery(e.target.value);
                  setRoomHoldRoom(null);
                }}
                placeholder={previousImport?.roomHold && keepExistingRoomHold ? "Search to replace existing room hold..." : "Search for a room..."}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900"
              />

              {roomHoldRoom && (
                <div className="mt-2 flex items-center justify-between">
                  <p className="text-sm text-green-600">
                    Selected: {roomHoldRoom.resourceName}
                    {roomHoldRoom.capacity && ` (Capacity: ${roomHoldRoom.capacity})`}
                  </p>
                  <button
                    onClick={createRoomHold}
                    disabled={loading}
                    className="ml-2 px-3 py-1 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
                  >
                    {loading ? "Creating..." : previousImport?.roomHold ? "Replace Room Hold" : "Create Room Hold"}
                  </button>
                </div>
              )}

              {/* Search results dropdown */}
              {roomHoldSearchQuery.length >= 2 && !roomHoldRoom && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-y-auto">
                  {searchingRooms ? (
                    <div className="p-3 text-sm text-gray-500">Searching...</div>
                  ) : roomSearchResults.length > 0 ? (
                    roomSearchResults.map((room) => (
                      <button
                        key={room.resourceId}
                        onClick={() => {
                          setRoomHoldRoom(room);
                          setRoomHoldSearchQuery(room.resourceName);
                          setRoomSearchResults([]);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-gray-100"
                      >
                        <div className="font-medium text-gray-800">
                          {room.resourceName}
                        </div>
                        {room.capacity && (
                          <div className="text-sm text-gray-500">
                            Capacity: {room.capacity}
                          </div>
                        )}
                      </button>
                    ))
                  ) : (
                    <div className="p-3 text-sm text-gray-500">No rooms found</div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Individual Room Selection */}
        <div className="mb-6">
          <h3 className="font-medium text-gray-800 mb-2">
            Individual Meeting Rooms (Optional)
          </h3>
          <p className="text-sm text-gray-600 mb-4">
            Optionally select specific rooms for each session. Leave empty to use text location from the doc.
          </p>

          <div className="space-y-3 max-h-96 overflow-y-auto">
            {previewData.events?.map((event) => (
              <div
                key={event.index}
                className="border border-gray-200 rounded-md p-3"
              >
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h4 className="font-medium text-gray-800 text-sm">{event.section}</h4>
                    <p className="text-xs text-gray-600">
                      {event.startTime} - {event.endTime}
                    </p>
                  </div>
                  {roomSelections[event.index] && (
                    <button
                      onClick={() => handleClearRoom(event.index)}
                      className="text-xs text-red-600 hover:text-red-800"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="relative">
                  <input
                    type="text"
                    value={roomSearchQuery[event.index] || ""}
                    onChange={(e) => {
                      setRoomSearchQuery((prev) => ({
                        ...prev,
                        [event.index]: e.target.value,
                      }));
                      setActiveRoomSearch(event.index);
                      if (roomSelections[event.index]) {
                        handleClearRoom(event.index);
                      }
                    }}
                    onFocus={() => setActiveRoomSearch(event.index)}
                    placeholder={event.location || "Search for a room..."}
                    className="w-full px-2 py-1 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 text-gray-900"
                  />

                  {roomSelections[event.index] && (
                    <p className="mt-1 text-xs text-green-600">
                      Room: {roomNames[event.index]}
                    </p>
                  )}

                  {/* Search results dropdown */}
                  {activeRoomSearch === event.index &&
                    roomSearchQuery[event.index]?.length >= 2 &&
                    !roomSelections[event.index] && (
                      <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-40 overflow-y-auto">
                        {searchingRooms ? (
                          <div className="p-2 text-xs text-gray-500">Searching...</div>
                        ) : roomSearchResults.length > 0 ? (
                          roomSearchResults.map((room) => (
                            <button
                              key={room.resourceId}
                              onClick={() => handleRoomSelect(event.index, room)}
                              className="w-full px-2 py-1 text-left hover:bg-gray-100 text-sm"
                            >
                              <div className="font-medium text-gray-800">
                                {room.resourceName}
                              </div>
                              {room.capacity && (
                                <div className="text-xs text-gray-500">
                                  Capacity: {room.capacity}
                                </div>
                              )}
                            </button>
                          ))
                        ) : (
                          <div className="p-2 text-xs text-gray-500">No rooms found</div>
                        )}
                      </div>
                    )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={handleReset}
            className="flex-1 bg-gray-100 text-gray-700 py-2 px-4 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              setUseRoomHold(!!roomHoldCreated);
              setStep("preview");
            }}
            className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors"
          >
            Continue to Preview
          </button>
        </div>
      </div>
    );
  }

  // Step 2b: Diff View (for resync)
  if (step === "diff-view" && eventDiff && previewData?.success) {
    const hasChanges = eventDiff.updated.length > 0 || eventDiff.added.length > 0 || eventDiff.removed.length > 0;

    // Calculate expected room hold times based on current schedule
    const expectedHoldTimes = calculateRoomHoldTimes();
    const existingRoomHold = previousImport?.roomHold;

    // Check if room hold times need updating
    const roomHoldTimesChanged = existingRoomHold && expectedHoldTimes && (
      existingRoomHold.startTime !== expectedHoldTimes.startTime ||
      existingRoomHold.endTime !== expectedHoldTimes.endTime
    );

    return (
      <div className="max-w-4xl mx-auto p-6 bg-white rounded-lg shadow-md">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">Changes Detected</h2>
            <p className="text-gray-600 text-sm">
              Date: <span className="font-medium">{previewData.date}</span>
            </p>
          </div>
          <button
            onClick={() => setStep("resync-choice")}
            className="text-gray-600 hover:text-gray-800 text-sm"
          >
            ← Back
          </button>
        </div>

        {/* Room Hold Section */}
        {existingRoomHold && (
          <div className={`mb-6 p-4 border rounded-md ${roomHoldTimesChanged ? "bg-yellow-50 border-yellow-200" : "bg-blue-50 border-blue-200"}`}>
            <div className="flex items-start justify-between">
              <div>
                <p className={`font-medium ${roomHoldTimesChanged ? "text-yellow-800" : "text-blue-800"}`}>
                  {roomHoldTimesChanged ? "Room Hold Needs Update" : "Room Hold"}
                </p>
                <p className={`text-sm mt-1 ${roomHoldTimesChanged ? "text-yellow-700" : "text-blue-700"}`}>
                  {existingRoomHold.roomName}
                </p>
                <p className={`text-sm ${roomHoldTimesChanged ? "text-yellow-700" : "text-blue-700"}`}>
                  Current: {existingRoomHold.startTime} - {existingRoomHold.endTime}
                </p>
                {roomHoldTimesChanged && expectedHoldTimes && (
                  <p className="text-sm text-yellow-700 font-medium">
                    Should be: {expectedHoldTimes.startTime} - {expectedHoldTimes.endTime}
                  </p>
                )}
              </div>
              {roomHoldTimesChanged && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updateRoomHoldTimes}
                    onChange={(e) => setUpdateRoomHoldTimes(e.target.checked)}
                    className="w-4 h-4 text-yellow-600 border-gray-300 rounded focus:ring-yellow-500"
                  />
                  <span className="text-sm text-yellow-700">Update times</span>
                </label>
              )}
            </div>
          </div>
        )}

        {!hasChanges && !roomHoldTimesChanged ? (
          <div className="p-4 bg-green-50 border border-green-200 rounded-md mb-6">
            <p className="text-green-800 font-medium">No changes detected</p>
            <p className="text-sm text-green-700 mt-1">
              The document matches the previous import. All {eventDiff.unchanged.length} events are unchanged.
            </p>
          </div>
        ) : (
          <div className="space-y-6 mb-6">
            {/* Updated Events */}
            {eventDiff.updated.length > 0 && (
              <div className="border border-yellow-200 rounded-md overflow-hidden">
                <div className="bg-yellow-50 px-4 py-2 border-b border-yellow-200">
                  <h3 className="font-medium text-yellow-800">
                    Updated ({eventDiff.updated.length} event{eventDiff.updated.length > 1 ? "s" : ""})
                  </h3>
                </div>
                <div className="divide-y divide-gray-100">
                  {eventDiff.updated.map((event) => (
                    <div key={event.index} className="p-4">
                      <div className="font-medium text-gray-800">{event.newData!.section}</div>
                      <div className="text-sm text-gray-600 mt-1">
                        {event.newData!.startTime} - {event.newData!.endTime}
                      </div>
                      <div className="mt-2 text-sm">
                        <span className="text-yellow-700">Changes: </span>
                        <span className="text-gray-600">{event.changes!.join(", ")}</span>
                      </div>

                      {/* Room selection for updated event */}
                      <div className="mt-3">
                        <label className="block text-sm font-medium text-gray-700 mb-1">Room</label>
                        <div className="relative">
                          <input
                            type="text"
                            value={roomSearchQuery[event.index] || event.newData!.location || ""}
                            onChange={(e) => {
                              setRoomSearchQuery((prev) => ({
                                ...prev,
                                [event.index]: e.target.value,
                              }));
                              setActiveRoomSearch(event.index);
                              if (roomSelections[event.index]) {
                                handleClearRoom(event.index);
                              }
                            }}
                            onFocus={() => setActiveRoomSearch(event.index)}
                            placeholder="Search for a room..."
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 text-sm"
                          />
                          {roomSelections[event.index] && (
                            <p className="mt-1 text-sm text-green-600">
                              Room selected: {getRoomDisplayName(event.index)}
                            </p>
                          )}
                          {activeRoomSearch === event.index && (
                            <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-48 overflow-y-auto">
                              {searchingRooms ? (
                                <div className="p-3 text-sm text-gray-500">Searching...</div>
                              ) : roomSearchResults.length > 0 ? (
                                roomSearchResults.map((room) => (
                                  <button
                                    key={room.resourceId}
                                    onClick={() => handleRoomSelect(event.index, room)}
                                    className="w-full px-3 py-2 text-left hover:bg-gray-100 text-sm"
                                  >
                                    <div className="font-medium text-gray-800">{room.resourceName}</div>
                                    {room.capacity && (
                                      <div className="text-xs text-gray-500">Capacity: {room.capacity}</div>
                                    )}
                                  </button>
                                ))
                              ) : roomSearchQuery[event.index]?.length >= 2 ? (
                                <div className="p-3 text-sm text-gray-500">No rooms found</div>
                              ) : (
                                <div className="p-3 text-sm text-gray-500">Type at least 2 characters</div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* New Events */}
            {eventDiff.added.length > 0 && (
              <div className="border border-green-200 rounded-md overflow-hidden">
                <div className="bg-green-50 px-4 py-2 border-b border-green-200">
                  <h3 className="font-medium text-green-800">
                    New ({eventDiff.added.length} event{eventDiff.added.length > 1 ? "s" : ""})
                  </h3>
                </div>
                <div className="divide-y divide-gray-100">
                  {eventDiff.added.map((event) => {
                    const eventData = event.data as {
                      section: string;
                      startTime: string;
                      endTime: string;
                      attendeeEmails: string[];
                      location: string;
                    };
                    return (
                      <div key={event.index} className="p-4">
                        <div className="font-medium text-gray-800">{eventData.section}</div>
                        <div className="text-sm text-gray-600 mt-1">
                          {eventData.startTime} - {eventData.endTime}
                        </div>
                        {eventData.attendeeEmails.length > 0 && (
                          <div className="text-sm text-gray-500 mt-1">
                            {eventData.attendeeEmails.length} attendee{eventData.attendeeEmails.length > 1 ? "s" : ""}
                          </div>
                        )}

                        {/* Room selection for new event */}
                        <div className="mt-3">
                          <label className="block text-sm font-medium text-gray-700 mb-1">Room</label>
                          <div className="relative">
                            <input
                              type="text"
                              value={roomSearchQuery[event.index] || eventData.location || ""}
                              onChange={(e) => {
                                setRoomSearchQuery((prev) => ({
                                  ...prev,
                                  [event.index]: e.target.value,
                                }));
                                setActiveRoomSearch(event.index);
                                if (roomSelections[event.index]) {
                                  handleClearRoom(event.index);
                                }
                              }}
                              onFocus={() => setActiveRoomSearch(event.index)}
                              placeholder="Search for a room..."
                              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 text-sm"
                            />
                            {roomSelections[event.index] && (
                              <p className="mt-1 text-sm text-green-600">
                                Room selected: {getRoomDisplayName(event.index)}
                              </p>
                            )}
                            {activeRoomSearch === event.index && (
                              <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-48 overflow-y-auto">
                                {searchingRooms ? (
                                  <div className="p-3 text-sm text-gray-500">Searching...</div>
                                ) : roomSearchResults.length > 0 ? (
                                  roomSearchResults.map((room) => (
                                    <button
                                      key={room.resourceId}
                                      onClick={() => handleRoomSelect(event.index, room)}
                                      className="w-full px-3 py-2 text-left hover:bg-gray-100 text-sm"
                                    >
                                      <div className="font-medium text-gray-800">{room.resourceName}</div>
                                      {room.capacity && (
                                        <div className="text-xs text-gray-500">Capacity: {room.capacity}</div>
                                      )}
                                    </button>
                                  ))
                                ) : roomSearchQuery[event.index]?.length >= 2 ? (
                                  <div className="p-3 text-sm text-gray-500">No rooms found</div>
                                ) : (
                                  <div className="p-3 text-sm text-gray-500">Type at least 2 characters</div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Removed Events */}
            {eventDiff.removed.length > 0 && (
              <div className="border border-red-200 rounded-md overflow-hidden">
                <div className="bg-red-50 px-4 py-2 border-b border-red-200">
                  <h3 className="font-medium text-red-800">
                    Removed ({eventDiff.removed.length} event{eventDiff.removed.length > 1 ? "s" : ""})
                  </h3>
                  <p className="text-sm text-red-600 mt-1">
                    These events exist in your calendar but are no longer in the document.
                  </p>
                </div>
                <div className="divide-y divide-gray-100">
                  {eventDiff.removed.map((event) => {
                    const eventData = event.data as ImportedEvent;
                    return (
                      <div key={event.index} className="p-4">
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="font-medium text-gray-800">{eventData.section}</div>
                            <div className="text-sm text-gray-600 mt-1">
                              {eventData.startTime} - {eventData.endTime}
                            </div>
                          </div>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={deleteRemovedEvents[event.index] || false}
                              onChange={(e) => {
                                setDeleteRemovedEvents((prev) => ({
                                  ...prev,
                                  [event.index]: e.target.checked,
                                }));
                              }}
                              className="w-4 h-4 text-red-600 border-gray-300 rounded focus:ring-red-500"
                            />
                            <span className="text-sm text-red-700">Delete from calendar</span>
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Unchanged Events */}
            {eventDiff.unchanged.length > 0 && (
              <div className="border border-gray-200 rounded-md overflow-hidden">
                <div className="bg-gray-50 px-4 py-2 border-b border-gray-200">
                  <h3 className="font-medium text-gray-700">
                    Unchanged ({eventDiff.unchanged.length} event{eventDiff.unchanged.length > 1 ? "s" : ""})
                  </h3>
                </div>
                <div className="p-4 text-sm text-gray-500">
                  {eventDiff.unchanged.map((event) => {
                    const eventData = event.data as ImportedEvent;
                    return (
                      <div key={event.index} className="py-1">
                        {eventData.startTime} - {eventData.section}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex gap-3">
          <button
            onClick={handleReset}
            className="flex-1 bg-gray-100 text-gray-700 py-2 px-4 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleApplyChanges}
            disabled={loading || (!hasChanges && !updateRoomHoldTimes)}
            className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? "Applying Changes..." : (hasChanges || updateRoomHoldTimes) ? "Apply Changes" : "No Changes"}
          </button>
        </div>
      </div>
    );
  }

  // Step 2: Preview & Room Selection (for fresh import)
  if (step === "preview" && previewData?.success) {
    return (
      <div className="max-w-4xl mx-auto p-6 bg-white rounded-lg shadow-md">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">Preview Schedule</h2>
            <p className="text-gray-600 text-sm">
              Date: <span className="font-medium">{previewData.date}</span> |{" "}
              {previewData.events?.length} events
            </p>
          </div>
          <button
            onClick={() => setStep("room-hold")}
            className="text-gray-600 hover:text-gray-800 text-sm"
          >
            ← Back
          </button>
        </div>

        {previewData.parsingWarnings && previewData.parsingWarnings.length > 0 && (
          <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-md">
            <p className="font-medium text-yellow-800 text-sm">Parsing Warnings:</p>
            <ul className="text-sm text-yellow-700 list-disc list-inside">
              {previewData.parsingWarnings.map((warning, i) => (
                <li key={i}>{warning}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Room Hold Banner - show for new or existing */}
        {roomHoldCreated && (
          <div className="mb-4 p-4 bg-green-50 border border-green-200 rounded-md">
            <p className="text-green-800 font-medium">Room Hold Created</p>
            <p className="text-sm text-green-700 mt-1">
              {roomHoldCreated.roomName} booked from {roomHoldCreated.startTime} to {roomHoldCreated.endTime}
            </p>
            {roomHoldCreated.eventLink && (
              <a
                href={roomHoldCreated.eventLink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-green-600 hover:underline mt-1 inline-block"
              >
                View in Calendar →
              </a>
            )}
          </div>
        )}
        {!roomHoldCreated && previousImport?.roomHold && keepExistingRoomHold && (
          <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-md">
            <p className="text-blue-800 font-medium">Existing Room Hold (will be kept)</p>
            <p className="text-sm text-blue-700 mt-1">
              {previousImport.roomHold.roomName}: {previousImport.roomHold.startTime} - {previousImport.roomHold.endTime}
            </p>
          </div>
        )}

        {/* Summary before creating */}
        <div className="mb-6 p-4 bg-gray-50 border border-gray-200 rounded-md">
          <h3 className="font-medium text-gray-800 mb-3">Summary - What will be created:</h3>
          {roomHoldCreated && (
            <div className="mb-3 pb-3 border-b border-gray-200">
              <span className="text-green-600 font-medium">Room Hold:</span>{" "}
              <span className="text-gray-700">{roomHoldCreated.roomName}</span>{" "}
              <span className="text-gray-500">({roomHoldCreated.startTime} - {roomHoldCreated.endTime})</span>
            </div>
          )}
          {!roomHoldCreated && previousImport?.roomHold && keepExistingRoomHold && (
            <div className="mb-3 pb-3 border-b border-gray-200">
              <span className="text-blue-600 font-medium">Room Hold (existing):</span>{" "}
              <span className="text-gray-700">{previousImport.roomHold.roomName}</span>{" "}
              <span className="text-gray-500">({previousImport.roomHold.startTime} - {previousImport.roomHold.endTime})</span>
            </div>
          )}
          <div className="space-y-2 text-sm">
            {previewData.events?.map((event) => {
              const hasIndividualRoom = !!roomSelections[event.index];
              const roomName = roomNames[event.index];
              const totalAttendees = event.attendeeEmails.length + (event.leadEmail ? 1 : 0);
              const hasAnyRoomHold = roomHoldCreated || (previousImport?.roomHold && keepExistingRoomHold);

              return (
                <div key={event.index} className="flex items-start gap-2 py-1 border-b border-gray-100 last:border-0">
                  <span className="text-gray-400 w-16 flex-shrink-0">{event.startTime}</span>
                  <div className="flex-1">
                    <span className="font-medium text-gray-800">[Shadow] {event.section}</span>
                    <div className="text-gray-600 text-xs mt-0.5">
                      {hasIndividualRoom ? (
                        <span className="text-green-600">Room: {roomName}</span>
                      ) : hasAnyRoomHold ? (
                        <span className="text-gray-500">Using room hold</span>
                      ) : event.location ? (
                        <span>Location: {event.location} (text only)</span>
                      ) : (
                        <span className="text-gray-400">No location</span>
                      )}
                      {totalAttendees > 0 && (
                        <span className="ml-2">| {totalAttendees} attendee{totalAttendees > 1 ? 's' : ''}</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex gap-3">
          <button
            onClick={handleReset}
            className="flex-1 bg-gray-100 text-gray-700 py-2 px-4 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleImport}
            disabled={loading}
            className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? "Creating Events..." : "Create Events"}
          </button>
        </div>
      </div>
    );
  }

  // Step 3: Results
  if (step === "results") {
    // Resync results
    if (resyncResults) {
      const totalChanges = resyncResults.updated + resyncResults.created + resyncResults.deleted;
      const hasFailures = resyncResults.failed > 0;

      return (
        <div className="max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-md">
          <h2 className="text-2xl font-bold mb-4 text-gray-800">Resync Results</h2>

          <div className={`p-4 rounded-md mb-6 ${hasFailures ? "bg-yellow-50 border border-yellow-200" : "bg-green-50 border border-green-200"}`}>
            <p className={`font-medium ${hasFailures ? "text-yellow-800" : "text-green-800"}`}>
              {hasFailures
                ? `Completed with ${resyncResults.failed} error(s)`
                : "All changes applied successfully"}
            </p>
          </div>

          <div className="space-y-3 mb-6">
            {resyncResults.roomHoldUpdated && (
              <div className="flex items-center gap-2 text-gray-700">
                <span className="text-blue-600 text-lg">⏱</span>
                <span>Room hold times updated</span>
              </div>
            )}
            {resyncResults.updated > 0 && (
              <div className="flex items-center gap-2 text-gray-700">
                <span className="text-yellow-600 text-lg">↻</span>
                <span>{resyncResults.updated} event{resyncResults.updated > 1 ? "s" : ""} updated</span>
              </div>
            )}
            {resyncResults.created > 0 && (
              <div className="flex items-center gap-2 text-gray-700">
                <span className="text-green-600 text-lg">+</span>
                <span>{resyncResults.created} event{resyncResults.created > 1 ? "s" : ""} created</span>
              </div>
            )}
            {resyncResults.deleted > 0 && (
              <div className="flex items-center gap-2 text-gray-700">
                <span className="text-red-600 text-lg">-</span>
                <span>{resyncResults.deleted} event{resyncResults.deleted > 1 ? "s" : ""} deleted</span>
              </div>
            )}
            {resyncResults.failed > 0 && (
              <div className="flex items-center gap-2 text-red-700">
                <span className="text-red-600 text-lg">!</span>
                <span>{resyncResults.failed} operation{resyncResults.failed > 1 ? "s" : ""} failed</span>
              </div>
            )}
          </div>

          <button
            onClick={handleReset}
            className="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors"
          >
            Import Another Schedule
          </button>
        </div>
      );
    }

    // Fresh import results
    return (
      <div className="max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-md">
        <h2 className="text-2xl font-bold mb-4 text-gray-800">Import Results</h2>

        {importResult?.success ? (
          <div className="space-y-4">
            <div className="p-4 bg-green-50 border border-green-200 rounded-md">
              <p className="font-medium text-green-800">
                Successfully created {importResult.created} of{" "}
                {importResult.totalEvents} events for {importResult.date}
              </p>
              {importResult.failed && importResult.failed > 0 && (
                <p className="text-sm text-yellow-700 mt-1">
                  {importResult.failed} event(s) failed to create
                </p>
              )}
            </div>

            {importResult.results && importResult.results.length > 0 && (
              <div className="border border-gray-200 rounded-md overflow-hidden">
                <div className="bg-gray-50 px-4 py-2 border-b border-gray-200">
                  <h3 className="font-medium text-gray-700">Step-by-Step Results</h3>
                </div>
                <ul className="divide-y divide-gray-200">
                  {importResult.results.map((event, i) => (
                    <li
                      key={i}
                      className={`px-4 py-3 ${
                        event.success ? "bg-white" : "bg-red-50"
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            {event.success ? (
                              <span className="text-green-600 text-lg">✓</span>
                            ) : (
                              <span className="text-red-600 text-lg">✗</span>
                            )}
                            <span className="font-medium text-gray-800">
                              {event.section}
                            </span>
                            {event.startTime && event.endTime && (
                              <span className="text-sm text-gray-500">
                                ({event.startTime} - {event.endTime})
                              </span>
                            )}
                          </div>

                          {event.success && (
                            <div className="ml-7 mt-1 text-sm text-gray-600 space-y-0.5">
                              {event.roomBooked ? (
                                <div className="flex items-center gap-1">
                                  <span className="text-green-600">→ Room booked:</span>
                                  <span className="font-medium">{roomNames[event.index] || event.roomBooked}</span>
                                </div>
                              ) : event.locationText ? (
                                <div className="flex items-center gap-1">
                                  <span className="text-gray-500">→ Location (text):</span>
                                  <span>{event.locationText}</span>
                                </div>
                              ) : (
                                <div className="text-gray-400">→ No location set</div>
                              )}
                              {event.attendeeCount !== undefined && event.attendeeCount > 0 && (
                                <div className="text-gray-500">
                                  → {event.attendeeCount} attendee{event.attendeeCount > 1 ? 's' : ''} invited
                                </div>
                              )}
                            </div>
                          )}

                          {!event.success && (
                            <div className="ml-7 mt-1 text-sm text-red-600">
                              → Error: {event.error}
                            </div>
                          )}
                        </div>

                        {event.success && event.eventLink && (
                          <a
                            href={event.eventLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline text-sm flex-shrink-0"
                          >
                            View →
                          </a>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 bg-red-50 border border-red-200 rounded-md">
            <p className="font-medium text-red-800">
              {importResult?.error || "Failed to create events"}
            </p>
          </div>
        )}

        <button
          onClick={handleReset}
          className="mt-6 w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors"
        >
          Import Another Schedule
        </button>
      </div>
    );
  }

  return null;
}
