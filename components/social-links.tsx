export const EXAM_ODIA_SOCIALS = [
  {
    id: "instagram",
    label: "Instagram",
    handle: "@examodia",
    href: "https://www.instagram.com/examodia/",
  },
  {
    id: "telegram",
    label: "Telegram",
    handle: "Join channel",
    href: "https://t.me/+UJqediLRznA0YzVl",
  },
  {
    id: "whatsapp",
    label: "WhatsApp",
    handle: "Join channel",
    href: "https://whatsapp.com/channel/0029Vb9YtJh0VycPlwS9Lg3a",
  },
] as const;

function SocialIcon({ id }: { id: (typeof EXAM_ODIA_SOCIALS)[number]["id"] }) {
  if (id === "instagram") {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="2" width="20" height="20" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (id === "telegram") {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 2 11 13" />
        <path d="m22 2-7 20-4-9-9-4Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
    </svg>
  );
}

export default function SocialLinks({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`social-links ${compact ? "is-compact" : ""}`} role="group" aria-label="Exam Odia social channels">
      {EXAM_ODIA_SOCIALS.map((item) => (
        <a
          key={item.id}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`social-link-btn is-${item.id}`}
          aria-label={`${item.label} (${item.handle})`}
        >
          <SocialIcon id={item.id} />
          <span>{compact ? item.label : `${item.label} · ${item.handle}`}</span>
        </a>
      ))}
    </div>
  );
}
