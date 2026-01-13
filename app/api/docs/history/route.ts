import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { findImportByDocId } from "@/lib/importHistory";

export async function GET(req: NextRequest) {
  try {
    // 1. Authenticate
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json(
        { error: "Not authenticated" },
        { status: 401 }
      );
    }

    // 2. Get docId from query params
    const { searchParams } = new URL(req.url);
    const docId = searchParams.get("docId");

    if (!docId) {
      return NextResponse.json(
        { error: "docId parameter is required" },
        { status: 400 }
      );
    }

    // 3. Check for existing import
    const record = await findImportByDocId(docId);

    if (record) {
      return NextResponse.json({
        found: true,
        record: {
          docId: record.docId,
          docUrl: record.docUrl,
          date: record.date,
          importedAt: record.importedAt,
          eventCount: record.events.length,
          events: record.events,
        },
      });
    } else {
      return NextResponse.json({
        found: false,
      });
    }
  } catch (error: unknown) {
    console.error("Error checking import history:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to check import history", details: errorMessage },
      { status: 500 }
    );
  }
}
