import { docs_v1 } from "googleapis";

export interface ScheduleRow {
  location: string;
  startTime: string; // HH:MM format
  endTime: string; // HH:MM format
  section: string; // Event title
  leadName: string | null; // Lead display name from doc
  leadEmail: string | null;
  attendeeEmails: string[];
  keyMessages: string; // Event description
}

export interface ParsedSchedule {
  date: string; // YYYY-MM-DD format
  rows: ScheduleRow[];
  errors: string[];
}

// Column name patterns (case-insensitive, matches if header contains the pattern)
const COLUMN_PATTERNS: { pattern: string; field: string }[] = [
  { pattern: "start time", field: "startTime" },
  { pattern: "start", field: "startTime" },
  { pattern: "end time", field: "endTime" },
  { pattern: "end", field: "endTime" },
  { pattern: "section", field: "section" },
  { pattern: "location", field: "location" },
  { pattern: "lead", field: "lead" },
  { pattern: "applied attendees", field: "attendees" },
  { pattern: "attendees", field: "attendees" },
  { pattern: "key messages", field: "keyMessages" },
  { pattern: "messages", field: "keyMessages" },
  { pattern: "description", field: "keyMessages" },
  { pattern: "notes", field: "keyMessages" },
];

export function extractDateFromTitle(title: string): string {
  // Parse title for YYYY/MM/DD pattern
  const match = title.match(/(\d{4})\/(\d{1,2})\/(\d{1,2})/);
  if (!match) {
    throw new Error(
      "Could not find date in document title. Expected format: YYYY/MM/DD"
    );
  }
  const [, year, month, day] = match;
  // Convert to YYYY-MM-DD format, padding month and day
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

export function normalizeTime(timeStr: string): string {
  // Handle various time formats:
  // - "9:00 AM", "9:00AM", "09:00 AM"
  // - "14:30", "9:00"
  // Returns HH:MM in 24-hour format

  const cleaned = timeStr.trim().toUpperCase();

  // Check for AM/PM format
  const ampmMatch = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (ampmMatch) {
    let hours = parseInt(ampmMatch[1], 10);
    const minutes = ampmMatch[2];
    const period = ampmMatch[3];

    if (period === "PM" && hours !== 12) {
      hours += 12;
    } else if (period === "AM" && hours === 12) {
      hours = 0;
    }

    return `${hours.toString().padStart(2, "0")}:${minutes}`;
  }

  // Check for 24-hour format
  const hourMatch = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (hourMatch) {
    const hours = hourMatch[1].padStart(2, "0");
    const minutes = hourMatch[2];
    return `${hours}:${minutes}`;
  }

  throw new Error(`Invalid time format: "${timeStr}". Expected HH:MM or H:MM AM/PM`);
}

function extractTextFromParagraph(paragraph: docs_v1.Schema$Paragraph): string {
  if (!paragraph.elements) return "";

  return paragraph.elements
    .map((element) => {
      if (element.textRun?.content) {
        return element.textRun.content;
      }
      // Include person mention names in text
      if (element.person?.personProperties?.name) {
        return element.person.personProperties.name;
      }
      return "";
    })
    .join("")
    .trim();
}

// Helper to extract email from various Google Docs person mention formats
function extractEmailFromPersonElement(element: any, inlineObjects?: { [key: string]: docs_v1.Schema$InlineObject }): string | null {
  // Format 1: Direct person element (newer Docs API)
  if (element.person?.personProperties?.email) {
    return element.person.personProperties.email;
  }

  // Format 2: Person ID that needs lookup
  if (element.person?.personId) {
    // The email might be derivable from personId in some cases
    // personId format is sometimes the email itself
    const personId = element.person.personId;
    if (personId.includes("@")) {
      return personId;
    }
  }

  // Format 3: Rich link with mailto URI
  if (element.richLink?.richLinkProperties?.uri?.startsWith("mailto:")) {
    return element.richLink.richLinkProperties.uri.replace("mailto:", "");
  }

  // Format 4: Text run with mailto link
  if (element.textRun?.textStyle?.link?.url?.startsWith("mailto:")) {
    return element.textRun.textStyle.link.url.replace("mailto:", "");
  }

  // Format 5: Inline object (older format)
  // Note: The person property exists in runtime but may not be in type definitions
  if (element.inlineObjectElement?.inlineObjectId && inlineObjects) {
    const inlineObj = inlineObjects[element.inlineObjectElement.inlineObjectId];
    const embeddedObject = inlineObj?.inlineObjectProperties?.embeddedObject as any;
    if (embeddedObject?.person?.personProperties?.email) {
      return embeddedObject.person.personProperties.email;
    }
  }

  return null;
}

function extractEmailsFromParagraph(
  paragraph: docs_v1.Schema$Paragraph,
  inlineObjects?: { [key: string]: docs_v1.Schema$InlineObject }
): string[] {
  const emails: string[] = [];

  if (!paragraph.elements) return emails;

  for (const element of paragraph.elements) {
    // Try to extract email using the helper function
    const email = extractEmailFromPersonElement(element, inlineObjects);
    if (email) {
      emails.push(email);
    }
  }

  // Also try to extract emails from plain text using regex
  const textContent = extractTextFromParagraph(paragraph);
  const emailRegex = /[\w.-]+@[\w.-]+\.\w+/g;
  const textEmails = textContent.match(emailRegex) || [];

  // Combine and deduplicate
  const allEmails = [...emails, ...textEmails];
  return [...new Set(allEmails)];
}

function extractCellContent(
  cell: docs_v1.Schema$TableCell,
  inlineObjects?: { [key: string]: docs_v1.Schema$InlineObject }
): { text: string; emails: string[] } {
  let text = "";
  const emails: string[] = [];

  if (!cell.content) return { text, emails };

  for (const content of cell.content) {
    if (content.paragraph) {
      text += extractTextFromParagraph(content.paragraph) + " ";
      emails.push(...extractEmailsFromParagraph(content.paragraph, inlineObjects));
    }
  }

  return {
    text: text.trim(),
    emails: [...new Set(emails)],
  };
}

function findColumnIndex(headers: string[], targetField: string): number {
  // Find patterns that map to this field, sorted by pattern length (longer = more specific)
  const patterns = COLUMN_PATTERNS
    .filter((p) => p.field === targetField)
    .sort((a, b) => b.pattern.length - a.pattern.length);

  for (let i = 0; i < headers.length; i++) {
    const normalizedHeader = headers[i].toLowerCase().trim();

    // Check if header contains any of the patterns for this field
    for (const { pattern } of patterns) {
      if (normalizedHeader.includes(pattern)) {
        return i;
      }
    }
  }

  return -1;
}

export function parseTableFromDocument(
  document: docs_v1.Schema$Document
): ParsedSchedule {
  const errors: string[] = [];

  // Extract date from title
  const title = document.title || "";
  let date: string;
  try {
    date = extractDateFromTitle(title);
  } catch (error) {
    throw new Error(
      `Failed to parse date from document title "${title}". Expected YYYY/MM/DD format.`
    );
  }

  // Find the Agenda table by looking for a table with the expected columns
  const content = document.body?.content || [];
  const inlineObjects = document.inlineObjects ?? undefined;
  let table: docs_v1.Schema$Table | null = null;
  let tableHeaders: string[] = [];
  let headerRowIndex = 0;

  // Required columns to identify the Agenda table
  const agendaIdentifiers = ["start", "end", "section"];

  // Track all tables found for debugging
  const allTablesFound: string[][] = [];

  for (const element of content) {
    if (element.table && element.table.tableRows && element.table.tableRows.length >= 2) {
      const candidateTable = element.table;
      const tableRows = candidateTable.tableRows!;

      // Check first few rows to find the header row (some tables have warning rows at top)
      for (let rowIdx = 0; rowIdx < Math.min(3, tableRows.length); rowIdx++) {
        const potentialHeaderRow = tableRows[rowIdx];

        if (potentialHeaderRow.tableCells) {
          const headers: string[] = [];
          for (const cell of potentialHeaderRow.tableCells) {
            const { text } = extractCellContent(cell, inlineObjects);
            headers.push(text);
          }

          // Only add first row to debug output
          if (rowIdx === 0) {
            allTablesFound.push(headers);
          }

          // Check if this row has the Agenda columns
          const headersLower = headers.map(h => h.toLowerCase());
          const hasAgendaColumns = agendaIdentifiers.every(id =>
            headersLower.some(h => h.includes(id))
          );

          if (hasAgendaColumns) {
            table = candidateTable;
            tableHeaders = headers;
            headerRowIndex = rowIdx;
            break;
          }
        }
      }

      if (table) break;
    }
  }

  if (!table || !table.tableRows || table.tableRows.length < 2) {
    const tablesDebug = allTablesFound.length > 0
      ? `Found ${allTablesFound.length} table(s) with headers: ${allTablesFound.map((h, i) => `\nTable ${i + 1}: [${h.join(", ")}]`).join("")}`
      : "No tables found in document.";
    throw new Error(
      `Could not find the Agenda table. Looking for a table with columns containing: start, end, section. ${tablesDebug}`
    );
  }

  // Use headers we already extracted when finding the table
  const headers = tableHeaders;

  // Map column indices
  const columnIndices = {
    location: findColumnIndex(headers, "location"),
    startTime: findColumnIndex(headers, "startTime"),
    endTime: findColumnIndex(headers, "endTime"),
    section: findColumnIndex(headers, "section"),
    lead: findColumnIndex(headers, "lead"),
    attendees: findColumnIndex(headers, "attendees"),
    keyMessages: findColumnIndex(headers, "keyMessages"),
  };

  // Validate required columns
  const requiredColumns = ["startTime", "endTime", "section"];
  const missingColumns: string[] = [];
  for (const col of requiredColumns) {
    if (columnIndices[col as keyof typeof columnIndices] === -1) {
      missingColumns.push(col);
    }
  }

  if (missingColumns.length > 0) {
    throw new Error(
      `Missing required columns: ${missingColumns.join(", ")}. ` +
      `Found headers: [${headers.join(", ")}]`
    );
  }

  // Parse data rows (start after the header row)
  const rows: ScheduleRow[] = [];
  const dataStartIndex = headerRowIndex + 1;

  for (let i = dataStartIndex; i < table.tableRows.length; i++) {
    const row = table.tableRows[i];
    if (!row.tableCells) continue;

    try {
      const cells = row.tableCells;

      const getCell = (index: number) => {
        if (index === -1 || index >= cells.length) return { text: "", emails: [] };
        return extractCellContent(cells[index], inlineObjects);
      };

      const locationCell = getCell(columnIndices.location);
      const startTimeCell = getCell(columnIndices.startTime);
      const endTimeCell = getCell(columnIndices.endTime);
      const sectionCell = getCell(columnIndices.section);
      const leadCell = getCell(columnIndices.lead);
      const attendeesCell = getCell(columnIndices.attendees);
      const keyMessagesCell = getCell(columnIndices.keyMessages);

      // Skip rows with empty required fields
      if (!startTimeCell.text || !endTimeCell.text || !sectionCell.text) {
        continue;
      }

      let startTime: string;
      let endTime: string;

      try {
        startTime = normalizeTime(startTimeCell.text);
      } catch (e) {
        errors.push(`Row ${i + 1}: Invalid start time "${startTimeCell.text}"`);
        continue;
      }

      try {
        endTime = normalizeTime(endTimeCell.text);
      } catch (e) {
        errors.push(`Row ${i + 1}: Invalid end time "${endTimeCell.text}"`);
        continue;
      }

      const scheduleRow: ScheduleRow = {
        location: locationCell.text,
        startTime,
        endTime,
        section: sectionCell.text,
        leadName: leadCell.text.trim() || null,
        leadEmail: leadCell.emails[0] || null,
        attendeeEmails: attendeesCell.emails,
        keyMessages: keyMessagesCell.text,
      };

      rows.push(scheduleRow);
    } catch (rowError) {
      errors.push(`Row ${i + 1}: ${rowError instanceof Error ? rowError.message : "Parse error"}`);
    }
  }

  if (rows.length === 0) {
    throw new Error("No valid schedule rows found in the table.");
  }

  return { date, rows, errors };
}
