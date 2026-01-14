import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { extractDocumentId, fetchDocumentContent } from "@/lib/googleDocs";
import { parseTableFromDocument } from "@/lib/docParser";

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
    const { documentUrl } = body;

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

    // 6. Parse schedule from document (but don't create events)
    let schedule;
    try {
      schedule = parseTableFromDocument(document);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to parse document" },
        { status: 400 }
      );
    }

    // 7. Return parsed schedule for preview
    return NextResponse.json({
      success: true,
      date: schedule.date,
      events: schedule.rows.map((row, index) => ({
        index,
        location: row.location,
        startTime: row.startTime,
        endTime: row.endTime,
        section: row.section,
        leadEmail: row.leadEmail,
        attendeeEmails: row.attendeeEmails,
        keyMessages: row.keyMessages,
      })),
      parsingWarnings: schedule.errors.length > 0 ? schedule.errors : undefined,
    });

  } catch (error: unknown) {
    console.error("Error previewing Google Doc:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to preview document", details: errorMessage },
      { status: 500 }
    );
  }
}
