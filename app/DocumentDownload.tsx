"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { signInAgain } from "./api";

const labels = {
  certificate: "Policy certificate",
  wording: "Full policy wording",
  receipt: "Download receipt",
};

export default function DocumentDownload({
  kind,
  id,
}: {
  kind: keyof typeof labels;
  id: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        "/api/me/documents/" + kind + "/" + encodeURIComponent(id),
        { cache: "no-store", signal: AbortSignal.timeout(32000) },
      );
      if (response.status === 401) return signInAgain();
      if (response.status === 409 && kind === "wording") {
        setError(
          "The enrolled wording version is unavailable. Please contact support.",
        );
        return;
      }
      if (
        !response.ok ||
        response.headers.get("content-type") !== "application/pdf"
      )
        throw new Error();
      const blob = await response.blob();
      if ((await blob.slice(0, 5).text()) !== "%PDF-") throw new Error();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `SurakshaSetu-${kind}-${id}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setError("Couldn’t download the PDF. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        className={kind === "receipt" ? "primary" : "document-link"}
        disabled={busy}
        onClick={download}
      >
        <Download size={16} aria-hidden="true" />
        {busy ? "Preparing PDF…" : labels[kind] + " (PDF)"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
