import Link from "next/link";
import { getNavCategories } from "@/lib/catalog";
import { store, whatsappUrl } from "@/lib/config";
import { getStoreContact } from "@/lib/store-contact";
import { Logo } from "./Logo";
import { Icon } from "./Icon";
import { getStoreSocial } from "@/lib/store-social";
import { SOCIAL_PLATFORMS } from "@/lib/social-links";
import { SocialIcon } from "./SocialIcon";

const helpColumn = {
  title: "Help",
  links: [
    { href: "/contact", label: "Contact us" },
    { href: "/faq", label: "FAQ" },
    { href: "/delivery-returns", label: "Delivery & returns" },
    { href: "/warranty", label: "Warranty" },
  ],
};

const companyColumn = {
  title: "Company",
  links: [
    { href: "/about", label: "About us" },
    { href: "/privacy", label: "Privacy policy" },
    { href: "/terms", label: "Terms of service" },
  ],
};

export async function Footer() {
  const [topCategories, contact, social] = await Promise.all([getNavCategories(), getStoreContact(), getStoreSocial()]);
  const socials = SOCIAL_PLATFORMS.filter(({ key }) => social[key]);
  const columns = [
    {
      title: "Shop",
      links: topCategories.map((c) => ({ href: `/category/${c.slug}`, label: c.name })),
    },
    helpColumn,
    companyColumn,
  ];
  return (
    <footer className="store-container mt-16 pb-24 sm:mt-20 sm:pb-8">
      <div className="mx-auto max-w-7xl overflow-hidden rounded-3xl bg-marine-900 text-white">
        <div className="grid gap-8 p-7 sm:p-10 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="eyebrow mb-4 text-marine-100">Real people. Really helpful.</p>
            <h2 className="text-[clamp(1.75rem,4vw,2.75rem)] font-semibold leading-tight tracking-[-0.04em]">
              Not sure what to get?
              <br />
              <span className="text-gold-400">We&apos;re here on WhatsApp.</span>
            </h2>
          </div>
          <div className="lg:justify-self-end lg:text-right">
            <p className="max-w-md text-sm text-marine-200 lg:ml-auto">
              Message us about any product, ask if it&apos;s in stock, or just get advice. We reply fast.
            </p>
            <a
              href={whatsappUrl(contact.whatsapp, "Hello Vichellins Nation, I have a question about a product.")}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex min-h-12 items-center gap-5 rounded-xl bg-gold-400 px-6 text-sm font-semibold text-marine-900 transition-colors hover:bg-gold-300"
            >
              Chat on WhatsApp
              <Icon name="arrow" className="h-4 w-4" />
            </a>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-12 grid max-w-7xl gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm text-muted">{store.description}</p>
          {socials.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">
              {socials.map((s) => (
                <li key={s.label}>
                  <a href={social[s.key]} aria-label={`Follow Vichellins Nation on ${s.label}`} title={s.label} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line text-marine-900 transition-colors hover:border-marine-700 hover:bg-marine-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marine-700">
                    <SocialIcon name={s.key} />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        {columns.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h3 className="text-sm font-semibold text-marine-900">{col.title}</h3>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="inline-flex min-h-11 items-center text-sm text-muted hover:text-marine-900">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="mx-auto mt-12 flex max-w-7xl flex-col gap-2 border-t border-line pt-6 text-xs text-muted sm:flex-row sm:justify-between">
        <p>© {new Date().getFullYear()} {store.name}. All rights reserved.</p>
        <p>Delivery within Lagos only.</p>
      </div>
    </footer>
  );
}
