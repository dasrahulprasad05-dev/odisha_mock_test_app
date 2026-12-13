"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type User = { id: string; displayName: string; email: string; role: "STUDENT" | "ADMIN" };
type Conversation = { id: string; displayName: string; email: string; latestMessage: string; latestAt: string; unreadCount: number };
type Message = { id: string; body: string; createdAt: string; senderId: string; senderName: string; senderRole: string };

export default function SupportCenter() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [studentId, setStudentId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const fetchMessages = useCallback(async (target: string, role: "STUDENT" | "ADMIN", markRead: boolean) => {
    const query = new URLSearchParams();
    if (role === "ADMIN") query.set("studentId", target);
    if (!markRead) query.set("markRead", "0");
    const suffix = query.toString() ? `?${query.toString()}` : "";
    const response = await fetch(`/api/support/messages${suffix}`, { cache: "no-store" });
    const data = (await response.json()) as { error?: string; messages?: Message[] };
    if (!response.ok) throw new Error(data.error ?? "Messages could not be loaded.");
    return data.messages ?? [];
  }, []);

  const fetchConversations = useCallback(async () => {
    const response = await fetch("/api/support/conversations", { cache: "no-store" });
    const data = (await response.json()) as { error?: string; conversations?: Conversation[] };
    if (!response.ok) throw new Error(data.error ?? "Inbox could not be loaded.");
    return data.conversations ?? [];
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then(async (data: { user: User | null }) => {
        if (cancelled) return;
        if (!data.user) {
          router.push("/login");
          return;
        }
        setUser(data.user);
        if (data.user.role === "ADMIN") {
          try {
            const list = await fetchConversations();
            if (!cancelled) {
              setConversations(list);
              setStudentId((previous) => (list.some((item) => item.id === previous) ? previous : list[0]?.id ?? ""));
            }
          } catch (error) {
            if (!cancelled) setNotice(error instanceof Error ? error.message : "Inbox could not be loaded.");
          }
        } else {
          setStudentId(data.user.id);
        }
      })
      .catch(() => {
        if (!cancelled) setNotice("Sign in to open Support.");
      });
    return () => {
      cancelled = true;
    };
  }, [fetchConversations, router]);

  useEffect(() => {
    if (!studentId || !user) return;
    let cancelled = false;
    const role = user.role;

    const loadInitial = async () => {
      try {
        const list = await fetchMessages(studentId, role, true);
        if (!cancelled) setMessages(list);
      } catch (error) {
        if (!cancelled) setNotice(error instanceof Error ? error.message : "Messages could not be loaded.");
      }
    };
    void loadInitial();

    const poll = window.setInterval(async () => {
      const visible = typeof document !== "undefined" && document.visibilityState === "visible";
      try {
        if (role === "ADMIN") {
          const list = await fetchConversations();
          if (!cancelled) setConversations(list);
        }
        const nextMessages = await fetchMessages(studentId, role, visible);
        if (!cancelled) setMessages(nextMessages);
      } catch {
        /* Silent background poll failure */
      }
    }, 12000);

    return () => {
      cancelled = true;
      window.clearInterval(poll);
    };
  }, [studentId, user, fetchMessages, fetchConversations]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!body.trim() || working || !user) return;
    setWorking(true);
    setNotice("");
    try {
      const response = await fetch("/api/support/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, ...(user.role === "ADMIN" ? { studentId } : {}) }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Message could not be sent.");
      setBody("");
      const [nextMessages, nextConvs] = await Promise.all([
        fetchMessages(studentId, user.role, true),
        user.role === "ADMIN" ? fetchConversations() : Promise.resolve(null),
      ]);
      setMessages(nextMessages);
      if (nextConvs) setConversations(nextConvs);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Message could not be sent.");
    } finally {
      setWorking(false);
    }
  }

  if (!user) return <div className="panel-card empty-box">Loading your secure inbox…</div>;

  return (
    <div className={`support-layout ${user.role === "ADMIN" ? "is-admin" : ""}`}>
      {user.role === "ADMIN" && (
        <aside className="panel-card support-inbox">
          <h2>Student inbox</h2>
          {conversations.length ? (
            conversations.map((item) => (
              <button
                key={item.id}
                className={`support-conv ${studentId === item.id ? "active" : ""}`}
                onClick={() => {
                  if (studentId !== item.id) {
                    setMessages([]);
                    setStudentId(item.id);
                  }
                  setNotice("");
                }}
              >
                <b>{item.displayName}</b>
                <small>{item.email}</small>
                <span>{item.latestMessage}</span>
                <i>{item.unreadCount ? `${item.unreadCount} new` : new Date(item.latestAt).toLocaleDateString()}</i>
              </button>
            ))
          ) : (
            <p style={{ color: "var(--ink-muted)", fontSize: 13 }}>No messages yet.</p>
          )}
        </aside>
      )}

      <section className="panel-card support-chat">
        <header>
          <div>
            <div className="kicker">PRIVATE SUPPORT</div>
            <h2>
              {user.role === "ADMIN"
                ? conversations.find((item) => item.id === studentId)?.displayName ?? "Select a conversation"
                : "Message the Exam Odia team"}
            </h2>
          </div>
          <span className="status-pill">Admin-monitored</span>
        </header>

        <div className="support-messages" aria-live="polite">
          {messages.map((message) => (
            <article key={message.id} className={`support-msg ${message.senderId === user.id ? "mine" : ""}`}>
              <small>
                {message.senderName} · {new Date(message.createdAt).toLocaleString()}
              </small>
              <p>{message.body}</p>
            </article>
          ))}
          {!messages.length && (
            <div className="empty-box" style={{ margin: "auto" }}>
              {user.role === "ADMIN" && !studentId
                ? "Choose a student conversation to read and reply."
                : "No messages yet. Send a message below to start."}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {notice && (
          <div className="app-notice is-alert" role="alert">
            <span>{notice}</span>
          </div>
        )}

        <form onSubmit={send} className="support-compose">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <label htmlFor="support-message" style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-secondary)" }}>
              Your message
            </label>
            {user.role === "STUDENT" && !body && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setBody("Hi Admin, please activate my test pack.\nPayer name: \nTransaction reference: ")
                }
              >
                Use pack activation template
              </button>
            )}
          </div>
          <textarea
            id="support-message"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={4000}
            rows={3}
            disabled={user.role === "ADMIN" && !studentId}
            placeholder="Write a message… (Do not share passwords, OTPs, or card/bank details)"
          />
          <div className="support-compose-foot">
            <small style={{ color: "var(--ink-soft)" }}>{body.length}/4000 · Never share passwords or OTPs</small>
            <button
              className="btn btn-primary"
              disabled={working || !body.trim() || (user.role === "ADMIN" && !studentId)}
            >
              {working ? "Sending…" : "Send message ↗"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
