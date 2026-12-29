"use client";

import { useEffect, useRef, useState } from "react";
import { History, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { request, Expired, notifyExpiry } from "./api";
import type { Turn } from "./Chat";

type Thread = { id: string; title: string; updated_at: string };

export default function SavedChats({
  busy,
  resume,
  removed,
}: {
  busy: boolean;
  resume: (id: string, turns: Turn[]) => void;
  removed: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState("");
  const revision = useRef(0);
  useEffect(
    () => () => {
      revision.current++;
      dialog.current?.close();
    },
    [],
  );

  async function run(action: "list" | "open" | "delete", id?: string) {
    const runId = ++revision.current;
    setError("");
    setLoading(true);
    setConfirm("");
    if (action === "list") {
      setItems([]);
      dialog.current?.showModal();
    }
    try {
      const path =
        action === "list"
          ? "me/chats"
          : "me/chats/" + id + (action === "delete" ? "/delete" : "");
      const data = await request(
        path,
        "session",
        action === "delete" ? {} : undefined,
      );
      if (revision.current !== runId) return;
      if (action === "list") setItems(data.chats);
      else if (action === "open") {
        resume(id!, data.turns);
        dialog.current?.close();
      } else {
        setItems((list) => list.filter((item) => item.id !== id));
        removed(id!);
      }
    } catch (e) {
      if (revision.current === runId && e instanceof Expired) {
        dialog.current?.close();
        return notifyExpiry();
      }
      if (revision.current === runId) setError((e as Error).message);
    } finally {
      if (revision.current === runId) setLoading(false);
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={() => run("list")}
      >
        <History /> Saved chats
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="saved-title"
        onClose={() => {
          revision.current++;
        }}
      >
        <div className="panel saved-chats">
          <button
            className="close"
            aria-label="Close saved chats"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
          <h2 id="saved-title">Saved chats</h2>
          <p>
            Resume a conversation from the last 30 days. Each chat keeps up to
            40 questions. Check your account for current balances and claim
            updates.
          </p>
          {loading && <p role="status">Loading…</p>}
          {error && (
            <p role="alert">
              {error}{" "}
              <button className="link" onClick={() => run("list")}>
                Try again
              </button>
            </p>
          )}
          {!loading && !error && !items.length && (
            <p>
              Turn on “Save to history” before sending a question to keep it
              here.
            </p>
          )}
          {items.map((item) => (
            <div className="saved-line" key={item.id}>
              <button
                className="saved-name"
                disabled={loading}
                onClick={() => run("open", item.id)}
              >
                {item.title}
                <small>
                  {new Date(item.updated_at).toLocaleString("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </small>
              </button>
              {confirm === item.id ? (
                <div>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={loading}
                    onClick={() => setConfirm("")}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={loading}
                    onClick={() => run("delete", item.id)}
                  >
                    Delete chat
                  </Button>
                </div>
              ) : (
                <Button
                  disabled={loading}
                  variant="ghost"
                  size="icon"
                  aria-label={"Delete " + item.title}
                  onClick={() => setConfirm(item.id)}
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          ))}
        </div>
      </dialog>
    </>
  );
}
