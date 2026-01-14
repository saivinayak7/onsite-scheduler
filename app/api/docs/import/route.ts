import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { extractDocumentId, fetchDocumentContent } from "@/lib/googleDocs";
import { parseTableFromDocument } from "@/lib/docParser";
import { batchCreateEvents } from "@/lib/batchCalendar";
import { saveImportRecord, ImportRecord, ImportedEvent, RoomHoldRecord } from "@/lib/importHistory";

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
    const {
      documentUrl,
      timeZone = "America/Los_Angeles",
      roomSelections = {}, // Map of event index to room email
      onlyIndices = null, // Optional: Only create events with these indices (for resync)
      roomHold = null, // Optional: Room hold info to save with import record
    } = body;

    // 3. Validate input
    if (!documentUrl) {
      return NextResponse.json(
        { error: "Document URL is required" },
        { status: 400 }
      );
    }

    // 4. Extract document ID from URL
    let documentId: string;
    try {
      documentId = extractDocumentId(documentUrl);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Invalid document URL" },
        { status: 400 }
      );
    }

    // 5. Fetch document content
    let document;
    try {
      // Pass tokens from session for production use
      const tokens = session.accessToken && session.refreshToken ? {
        access_token: session.accessToken,
        refresh_token: session.refreshToken,
        expires_at: session.expiresAt || 0,
      } : undefined;
      
      document = await fetchDocumentContent(documentId, tokens);
    } catch (error: any) {
      // Handle specific Google API errors
      if (error?.code === 404) {
        return NextResponse.json(
          { error: "Document not found. Check the URL and try again." },
          { status: 404 }
        );
      }
      if (error?.code === 403) {
        return NextResponse.json(
          { error: "Cannot access document. Make sure it's shared with your Google account." },
          { status: 403 }
        );
      }
      throw error;
    }

    // 6. Parse schedule from document
    let schedule;
    try {
      schedule = parseTableFromDocument(document);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to parse document" },
        { status: 400 }
      );
    }

    // Log parsed schedule for debugging
    console.log("Parsed schedule:", JSON.stringify(schedule, null, 2));

    // 7. Batch create calendar events (with room selections and optional index filtering)
    // Pass tokens from session for production use
    const tokens = session.accessToken && session.refreshToken ? {
      access_token: session.accessToken,
      refresh_token: session.refreshToken,
      expires_at: session.expiresAt || 0,
    } : undefined;
    
    const result = await batchCreateEvents(schedule, timeZone, roomSelections, onlyIndices, tokens);

    // 8. Save import history for resync capability
    if (result.successCount > 0) {
      const importedEvents: ImportedEvent[] = result.results
        .filter((r) => r.success && r.eventId)
        .map((r, idx) => {
          const row = schedule.rows[r.index];
          return {
            index: r.index,
            calendarEventId: r.eventId!,
            section: row.section,
            startTime: row.startTime,
            endTime: row.endTime,
            location: row.location || undefined,
            roomEmail: roomSelections[r.index] || undefined,
            attendeeEmails: [
              ...row.attendeeEmails,
              ...(row.leadEmail ? [row.leadEmail] : []),
            ],
          };
        });

      const importRecord: ImportRecord = {
        docId: documentId,
        docUrl: documentUrl,
        date: schedule.date,
        importedAt: new Date().toISOString(),
        events: importedEvents,
        roomHold: roomHold || undefined,
      };

      await saveImportRecord(importRecord);
      console.log(`Import history saved for doc ${documentId} with ${importedEvents.length} events`);
    }

    // 9. Return results
    return NextResponse.json({
      success: true,
      date: schedule.date,
      totalEvents: result.totalRows,
      created: result.successCount,
      failed: result.failureCount,
      results: result.results,
      sharedMeetLink: result.sharedMeetLink, // The shared Google Meet link for all events
      sharedConferenceData: result.sharedConferenceData, // For creating room hold with same Meet link
      parsingWarnings: schedule.errors.length > 0 ? schedule.errors : undefined,
      // Include parsed data for debugging
      debug: {
        parsedRows: schedule.rows.map(row => ({
          section: row.section,
          leadEmail: row.leadEmail,
          attendeeEmails: row.attendeeEmails,
        }))
      }
    });

  } catch (error: unknown) {
    console.error("Error importing from Google Doc:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to import schedule from document", details: errorMessage },
      { status: 500 }
    );
  }
}
