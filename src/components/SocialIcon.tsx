import type { SocialKey } from "@/lib/social-links";

export function SocialIcon({ name }: { name: SocialKey }) {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
    {name === "instagram" && <><path fillRule="evenodd" d="M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5Zm0 2a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3H7Zm5 3a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" /><circle cx="17.5" cy="6.5" r="1.2" /></>}
    {name === "facebook" && <path d="M14 22v-9h3l.5-4H14V7c0-1.2.4-2 2-2h2V1.5A24 24 0 0 0 15 1c-3 0-5 1.9-5 5.3V9H7v4h3v9h4Z" />}
    {name === "x" && <path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-5-7.6L5.2 22H2l8.4-9.6L2.5 2H9l4.5 6.9L18.9 2ZM17.8 20h1.7L7.9 4H6.1l11.7 16Z" />}
    {name === "tiktok" && <path d="M16.7 2c.4 2.8 2 4.5 4.3 4.7v3.5a9 9 0 0 1-4.3-1.3v7.2a6.4 6.4 0 1 1-5.5-6.3v3.6a3 3 0 1 0 2 2.8V2h3.5Z" />}
  </svg>;
}
