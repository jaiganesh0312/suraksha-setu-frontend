"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { notifyExpiry } from "./api";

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
  return (
    <FileDownload
      path={"me/documents/" + kind + "/" + encodeURIComponent(id)}
      name={kind + "-" + id}
      primary={kind === "receipt"}
      wording={kind === "wording"}
    >
      <Download size={16} aria-hidden="true" /> {labels[kind]} (PDF)
    </FileDownload>
  );
}

export function FileDownload({
  path,
  name,
  children,
  primary = false,
  wording = false,
  images = false,
}: {
  path: string;
  name: string;
  children: React.ReactNode;
  primary?: boolean;
  wording?: boolean;
  images?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/" + path, {
        cache: "no-store",
        signal: AbortSignal.timeout(32000),
      });
      if (response.status === 401) {
        setError("Session expired. Sign in again to download.");
        notifyExpiry();
        return;
      }
      if (response.status === 409 && wording) {
        setError(
          "The enrolled wording version is unavailable. Please contact support.",
        );
        return;
      }
      const media = response.headers
        .get("content-type")
        ?.split(";")[0]
        .trim()
        .toLowerCase();
      const ext =
        media === "application/pdf"
          ? "pdf"
          : images && media === "image/png"
            ? "png"
            : images && media === "image/jpeg"
              ? "jpg"
              : "";
      if (!response.ok || !ext) throw new Error();
      const blob = await response.blob();
      const bytes = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
      const signature =
        ext === "pdf"
          ? [37, 80, 68, 70, 45]
          : ext === "png"
            ? [137, 80, 78, 71, 13, 10, 26, 10]
            : [255, 216, 255];
      if (!signature.every((byte, i) => bytes[i] === byte)) throw new Error();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `SurakshaSetu-${name}.${ext}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setError("Couldn’t download the file. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        className={primary ? "primary" : "document-link"}
        disabled={busy}
        onClick={download}
      >
        {busy ? "Downloading…" : children}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
