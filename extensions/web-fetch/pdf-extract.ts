/**
 * PDF URL handler — downloads PDF and extracts text via PyPDF2/PyPDF.
 * Falls back to returning the raw PDF URL info if Python is unavailable.
 */

import { execSync } from "node:child_process";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const MAX_PDF_SIZE = 20 * 1024 * 1024; // 20MB

interface PdfResult {
  type: "pdf";
  text: string;
  pageCount: number;
  savedTo: string | null;
}

/**
 * Check if content type indicates PDF.
 */
export function isPdfContentType(contentType: string): boolean {
  return contentType.includes("application/pdf");
}

/**
 * Check if URL likely points to a PDF.
 */
export function isPdfUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.pathname.toLowerCase().endsWith(".pdf");
  } catch {
    return false;
  }
}

/**
 * Find available Python command.
 */
function findPython(): string | null {
  const candidates = ["python3", "python"];
  for (const cmd of candidates) {
    try {
      execSync(`${cmd} --version`, { stdio: "pipe", timeout: 5000 });
      return cmd;
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * Extract text from PDF buffer using Python + pypdf/PyPDF2.
 */
function extractWithPython(pdfPath: string): { text: string; pageCount: number } | null {
  const python = findPython();
  if (!python) return null;

  const script = `
import sys, json
try:
    from pypdf import PdfReader
except ImportError:
    try:
        from PyPDF2 import PdfReader
    except ImportError:
        print(json.dumps({"error": "No PDF library found. Install: pip install pypdf"}))
        sys.exit(0)

try:
    reader = PdfReader("${pdfPath.replace(/\\/g, "\\\\")}")
    text = ""
    for page in reader.pages:
        extracted = page.extract_text()
        if extracted:
            text += extracted + "\\n"
    result = {"text": text.strip(), "pageCount": len(reader.pages)}
    print(json.dumps(result))
except Exception as e:
    print(json.dumps({"error": str(e)}))
`;

  try {
    const output = execSync(`${python} -c "${script.replace(/"/g, '\\"')}"`, {
      timeout: 30_000,
      stdio: "pipe",
    }).toString("utf-8").trim();

    const parsed = JSON.parse(output);
    if (parsed.error) {
      console.error(`PDF extraction warning: ${parsed.error}`);
      return null;
    }
    return { text: parsed.text || "(empty PDF)", pageCount: parsed.pageCount || 0 };
  } catch {
    return null;
  }
}

/**
 * Download and extract PDF text.
 */
export async function extractPdf(
  url: string,
  buffer: Buffer,
  signal?: AbortSignal,
): Promise<PdfResult> {
  // Try Python extraction
  const tmpFile = join(tmpdir(), `pi-pdf-${randomBytes(6).toString("hex")}.pdf`);
  try {
    writeFileSync(tmpFile, buffer);

    const extracted = extractWithPython(tmpFile);

    if (extracted) {
      const text = `[PDF Content from ${url}]\nPages: ${extracted.pageCount}\n\n${extracted.text}`;
      return {
        type: "pdf",
        text: text.slice(0, 50_000),
        pageCount: extracted.pageCount,
        savedTo: null,
      };
    }

    // Fallback: return URL info
    const sizeKB = (buffer.length / 1024).toFixed(1);
    return {
      type: "pdf",
      text: `[PDF detected at ${url}]\nSize: ${sizeKB} KB\n\nUnable to extract text automatically. Install Python + pypdf for PDF text extraction:\n  pip install pypdf\n\nThen re-fetch this URL.`,
      pageCount: 0,
      savedTo: null,
    };
  } finally {
    try { unlinkSync(tmpFile); } catch { /* ignore */ }
  }
}
