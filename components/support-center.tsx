"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type User = { id: string; displayName: string; email: string; role: "STUDENT" | "ADMIN" };
type Conversation = { id: string; displayName: string; email: string; latestMessage: string; latestAt: string; unreadCount: number };
type Message = { id: string; body: string; createdAt: string; senderId: string; senderName: string; senderRole: string };

export default function SupportCenter() {
  const [user, setUser] = useState<User | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [studentId, setStudentId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);

  const loadMessages = useCallback(async (target: string, silent = false) => {
    if (!target) return;
    try {
      const response = await fetch(`/api/support/messages${user?.role === "ADMIN" ? `?studentId=${encodeURIComponent(target)}` : ""}`, { cache: "no-store" });
      const data = await response.json() as { error?: string; messages?: Message[] };
      if (!response.ok) throw new Error(data.error ?? "Messages could not be loaded.");
      setMessages(data.messages ?? []);
    } catch (error) { if (!silent) setNotice(error instanceof Error ? error.message : "Messages could not be loaded."); }
  }, [user]);

  const loadConversations = useCallback(async (silent = false) => {
    try {
      const response = await fetch("/api/support/conversations", { cache: "no-store" });
      const data = await response.json() as { error?: string; conversations?: Conversation[] };
      if (!response.ok) throw new Error(data.error ?? "Inbox could not be loaded.");
      const list = data.conversations ?? [];
      setConversations(list);
      setStudentId((previous) => list.some((item) => item.id === previous) ? previous : list[0]?.id ?? "");
    } catch (error) { if (!silent) setNotice(error instanceof Error ? error.message : "Inbox could not be loaded."); }
  }, []);

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" }).then((response) => response.json()).then((data: { user: User | null }) => {
      if (!data.user) { window.location.assign("/login"); return; }
      setUser(data.user);
      if (data.user.role === "ADMIN") void loadConversations();
      else setStudentId(data.user.id);
    }).catch(() => setNotice("Sign in to open Support."));
  }, [loadConversations]);

  useEffect(() => {
    if (!studentId) return;
    void loadMessages(studentId);
    const poll = window.setInterval(() => {
      if (user?.role === "ADMIN") void loadConversations(true);
      void loadMessages(studentId, true);
    }, 12000);
    return () => window.clearInterval(poll);
  }, [studentId, user?.role, loadMessages, loadConversations]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!body.trim() || working || !user) return;
    setWorking(true); setNotice("");
    try {
      const response = await fetch("/api/support/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body, ...(user.role === "ADMIN" ? { studentId } : {}) }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Message could not be sent.");
      setBody("");
      await loadMessages(studentId, true);
      if (user.role === "ADMIN") await loadConversations(true);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Message could not be sent."); }
    finally { setWorking(false); }
  }

  if (!user) return <div className="english-loading">Loading your secure inbox…</div>;
  return <div className={`support-layout ${user.role === "ADMIN" ? "support-admin-layout" : ""}`}>
    {user.role === "ADMIN" && <aside className="support-inbox"><h2>Student inbox</h2>{conversations.length ? conversations.map((item) => <button key={item.id} className={`support-conversation ${studentId === item.id ? "active" : ""}`} onClick={() => { setStudentId(item.id); setNotice(""); }}><b>{item.displayName}</b><small>{item.email}</small><span>{item.latestMessage}</span><i>{item.unreadCount ? `${item.unreadCount} new` : new Date(item.latestAt).toLocaleDateString()}</i></button>) : <p>No messages yet. Student conversations appear here when they contact Support.</p>}</aside>}
    <section className="support-chat"><header><div><div className="english-kicker">PRIVATE SUPPORT</div><h2>{user.role === "ADMIN" ? conversations.find((item) => item.id === studentId)?.displayName ?? "Select a conversation" : "Message the Odisha Prep team"}</h2></div><span>Admin-monitored</span></header>
      <div className="support-messages" aria-live="polite">{messages.map((message) => <article key={message.id} className={message.senderId === user.id ? "mine" : "theirs"}><small>{message.senderName} · {new Date(message.createdAt).toLocaleString()}</small><p>{message.body}</p></article>)}{!messages.length && <div className="support-empty">{user.role === "ADMIN" && !studentId ? "Choose a student conversation to read and reply." : "No messages yet. Send a message to start the conversation."}</div>}</div>
      <p className="support-privacy">Messages can be read by Odisha Prep administrators. Use Support for study or account help. Do not send passwords, one-time codes, or sensitive personal information.</p>
      {notice && <div className="account-notice" role="alert">{notice}</div>}
      <form onSubmit={send} className="support-compose"><label htmlFor="support-message">Your message</label><textarea id="support-message" value={body} onChange={(event) => setBody(event.target.value)} maxLength={4000} rows={3} disabled={user.role === "ADMIN" && !studentId} placeholder="Write a message…" /><div><small>{body.length}/4000</small><button className="english-primary" disabled={working || !body.trim() || (user.role === "ADMIN" && !studentId)}>{working ? "Sending…" : "Send message"}<span>↗</span></button></div></form>
    </section>
  </div>;
}
