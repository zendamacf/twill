"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toCsv } from "@/lib/csv";
import { COLUMNS, MAX_IMPORT_BYTES, type Skipped, skippedRows, TOO_LARGE } from "@/lib/import";
import { checkCsv, type ImportResult, importCsv } from "../actions";

type Report = Exclude<ImportResult, { error: string }>;

const count = (number: number, noun: string) => `${number} ${noun}${number === 1 ? "" : "s"}`;

function download(header: string[], skipped: Skipped[]) {
  const url = URL.createObjectURL(new Blob([toCsv(skippedRows(header, skipped))], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "skipped.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function ImportForm() {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function send(chosen: File, action: typeof checkCsv, imported: boolean) {
    setError("");
    if (chosen.size > MAX_IMPORT_BYTES) return setError(TOO_LARGE);
    startTransition(async () => {
      const form = new FormData();
      form.set("file", chosen);
      try {
        const result = await action(form);
        if ("error" in result) setError(result.error);
        else {
          setReport(result);
          setDone(imported);
        }
      } catch {
        setError(
          imported
            ? "The import may not have finished. Check your clothes, then try again. Items you have are skipped."
            : "That didn't work. Check your connection and try again.",
        );
      }
    });
  }

  function choose(chosen: File | null) {
    setFile(chosen);
    setReport(null);
    setDone(false);
    if (chosen) send(chosen, checkCsv, false);
  }

  return (
    <div className="fields import">
      <h1>Import CSV</h1>
      <p>
        Use the columns of an export: {COLUMNS.join(", ")}. Brand and Category are required, and dates are written
        YYYY-MM-DD. Photos aren’t included.
      </p>
      <label>
        CSV file
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={pending}
          // Cleared on opening, so that choosing the same file again, once corrected, checks it again.
          onClick={(event) => {
            event.currentTarget.value = "";
          }}
          onChange={(event) => choose(event.target.files?.[0] ?? null)}
        />
      </label>
      <p role="status">
        {pending && "Working…"}
        {!pending &&
          report &&
          (done
            ? `Added ${count(report.added, "item")}. Skipped ${count(report.skipped.length, "row")}.`
            : `${count(report.added, "item")} to add. ${count(report.skipped.length, "row")} to skip.`)}
      </p>
      {report && report.ignored.length > 0 && <p>Columns not imported: {report.ignored.join(", ")}.</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {report && report.skipped.length > 0 && (
        <>
          <ul className="skipped">
            {report.skipped.slice(0, 50).map((row) => (
              <li key={row.line}>
                Row {row.line}: {row.reason}
              </li>
            ))}
            {report.skipped.length > 50 && <li>And {report.skipped.length - 50} more.</li>}
          </ul>
          {/* Before an import, only when there is nothing to import. */}
          {(done || report.added === 0) && (
            <button type="button" className="secondary" onClick={() => download(report.header, report.skipped)}>
              Download skipped rows
            </button>
          )}
        </>
      )}
      {file && report && !done && report.added > 0 && (
        <button type="button" className="primary" disabled={pending} onClick={() => send(file, importCsv, true)}>
          Add {count(report.added, "item")}
        </button>
      )}
      {done && <Link href="/">See your clothes</Link>}
    </div>
  );
}
