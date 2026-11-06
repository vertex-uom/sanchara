import Link from "next/link";
import { Mail, MapPin, Phone, type LucideIcon } from "lucide-react";
import { FaFacebookF, FaInstagram, FaLinkedinIn, FaWhatsapp } from "react-icons/fa6";
import type { IconType } from "react-icons";
import { Logo } from "./logo";

// href null = page not built yet (shown as "coming soon").
// Same pages, in the same order, as the header nav.
const QUICK_LINKS: { label: string; href: string | null }[] = [
  { label: "Home", href: "/" },
  { label: "Discover stays", href: "/properties" },
  { label: "About us", href: "/about" },
  { label: "Contact us", href: "/contact" },
];

// TODO(confirm): the design has no profile URLs yet; add them when known.
const SOCIAL_LINKS: { label: string; icon: IconType; href: string | null }[] = [
  { label: "Facebook", icon: FaFacebookF, href: null },
  { label: "Instagram", icon: FaInstagram, href: null },
  { label: "LinkedIn", icon: FaLinkedinIn, href: null },
  { label: "WhatsApp", icon: FaWhatsapp, href: null },
];

// Contact details from the design.
const CONTACT = {
  email: "sanchara@gmail.com",
  phone: "+94 71461045",
  address: "Moratuwa, Sri Lanka",
};

const CONTACT_ITEMS: { label: string; value: string; icon: LucideIcon; href?: string }[] = [
  { label: "Email", value: CONTACT.email, icon: Mail, href: `mailto:${CONTACT.email}` },
  { label: "Phone", value: CONTACT.phone, icon: Phone, href: `tel:${CONTACT.phone.replace(/\s/g, "")}` },
  { label: "Address", value: CONTACT.address, icon: MapPin },
];

const headingClass = "text-xs font-semibold tracking-[0.14em] text-brand-lagoon uppercase";
const linkClass =
  "focus-ring inline-flex min-h-11 items-center rounded-sm text-white/80 transition-colors hover:text-white motion-reduce:transition-none sm:min-h-8";
const socialClass =
  "flex size-11 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/15 sm:size-10";

// Footer for the central site's content pages.
export function CentralFooter() {
  return (
    <footer className="relative overflow-hidden bg-brand-tropical bg-linear-to-br from-transparent to-black/25 text-white">
      {/* Soft teal glow behind the brand column; decoration only. */}
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 -left-32 size-120 rounded-full bg-brand-teal/20 blur-3xl" />

      <div className="page-container relative grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1.3fr] lg:gap-16">
        <div className="max-w-sm">
          <Link href="/" aria-label="Sanchara home" className="focus-ring inline-flex rounded-full pr-2">
            <Logo />
          </Link>
          <p className="mt-4 text-sm font-medium text-brand-aqua">Your Travel Partner</p>
          <p className="mt-2 text-sm leading-relaxed text-white/70">
            Book direct with small accommodation businesses in Sri Lanka. Real places, real reviews, and the full price before you pay.
          </p>

          <ul aria-label="Follow us" className="mt-6 flex flex-wrap gap-3">
            {SOCIAL_LINKS.map((social) => {
              const Icon = social.icon;
              return (
                <li key={social.label}>
                  {social.href ? (
                    <a
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={social.label}
                      className={`focus-ring ${socialClass} transition-colors hover:bg-brand-teal hover:ring-brand-teal motion-reduce:transition-none`}
                    >
                      <Icon aria-hidden="true" className="size-4.5" />
                      <span className="sr-only">{social.label} (opens in a new tab)</span>
                    </a>
                  ) : (
                    <span aria-disabled="true" title={`${social.label} (coming soon)`} className={`${socialClass} opacity-60`}>
                      <Icon aria-hidden="true" className="size-4.5" />
                      <span className="sr-only">{social.label} (coming soon)</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <nav aria-labelledby="footer-quick-links">
          <h2 id="footer-quick-links" className={headingClass}>
            Explore
          </h2>
          <ul className="mt-4 space-y-1 text-sm">
            {QUICK_LINKS.map((link) => (
              <li key={link.label}>
                {link.href ? (
                  <Link href={link.href} className={linkClass}>
                    {link.label}
                  </Link>
                ) : (
                  <span aria-disabled="true" title="Coming soon" className="inline-flex min-h-11 items-center text-white/60 sm:min-h-8">
                    {link.label}
                    <span className="sr-only"> (coming soon)</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className={headingClass}>Get in touch</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {CONTACT_ITEMS.map((item) => {
              const Icon = item.icon;
              const body = (
                <>
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-brand-aqua">
                    <Icon className="size-4" strokeWidth={1.75} />
                  </span>
                  <span className="sr-only">{item.label}: </span>
                  {item.value}
                </>
              );
              return (
                <li key={item.label}>
                  {item.href ? (
                    <a href={item.href} className={`${linkClass} gap-3`}>
                      {body}
                    </a>
                  ) : (
                    <span className="inline-flex min-h-11 items-center gap-3 text-white/80 sm:min-h-8">{body}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="relative border-t border-white/10">
        <div className="page-container flex flex-col items-center gap-2 py-5 text-xs text-white/60 sm:flex-row sm:justify-between">
          <p>© 2026 Sanchara. All rights reserved.</p>
          <div className="flex items-center gap-3">
            <Link href="/privacy" className={linkClass}>
              Privacy Policy
            </Link>
            <span aria-hidden="true" className="size-1 rounded-full bg-white/30" />
            <Link href="/terms" className={linkClass}>
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
