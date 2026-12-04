"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";

const nav = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop" },
  { href: "/workspace", label: "Workspace" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === href : pathname.startsWith(href);
}

function PendingHint() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" className={`ml-1 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-current transition-opacity ${pending ? "animate-pulse opacity-100" : "opacity-0"}`} />;
}

export function DesktopNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="hidden shrink-0 items-center gap-1 lg:flex">
      {nav.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={isActive(pathname, item.href) ? "page" : undefined}
          className="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-medium text-muted transition-colors hover:bg-surface hover:text-marine-700 aria-[current=page]:bg-marine-50 aria-[current=page]:text-marine-700"
        >
          {item.label}<PendingHint />
        </Link>
      ))}
    </nav>
  );
}

export function MobileNavLinks() {
  const pathname = usePathname();
  return (
    <ul className="space-y-1">
      {nav.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            aria-current={isActive(pathname, item.href) ? "page" : undefined}
            className="block rounded-lg px-3 py-2.5 text-sm font-medium text-marine-900 hover:bg-surface aria-[current=page]:bg-marine-50 aria-[current=page]:text-marine-700"
          >
            {item.label}<PendingHint />
          </Link>
        </li>
      ))}
    </ul>
  );
}
