import Link from "next/link";
import { MapPin } from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Container } from "@/components/common/Container";
import { BRANDING } from "@/constants/branding";
import { FOOTER_SECTIONS, SOCIAL_LINKS_CONFIG } from "@/config/site";

export function Footer() {
  const configuredSocials = SOCIAL_LINKS_CONFIG.filter((item) => item.configured && item.href);

  return (
    <footer className="border-t border-[#E2E8F0] bg-[#064E3B] text-white">
      <Container size="wide" className="pt-10 pb-24 sm:pt-12 lg:pb-12">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Summary */}
          <div className="space-y-4 lg:col-span-4">
            <OoruNodiBrand size="md" showTagline inverted />
            <p className="max-w-sm text-sm leading-relaxed text-white/80">
              {BRANDING.fullTitle} connecting travelers with verified homestays, tourist guides,
              cultural performances, local cuisine, handicrafts, and rural tourism across{" "}
              {BRANDING.regionScope}.
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-gold">
              <MapPin className="size-3.5" />
              <span>{BRANDING.regionScope}</span>
            </div>

            <div className="pt-2">
              {configuredSocials.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {configuredSocials.map((social) => (
                    <a
                      key={social.id}
                      href={social.href ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
                    >
                      {social.label}
                    </a>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-white/75">
                  Questions or partner inquiries?{" "}
                  <Link href="/contact" className="font-semibold text-gold hover:underline">
                    Contact Us
                  </Link>
                </p>
              )}
            </div>
          </div>

          {/* Navigation Columns */}
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-3 lg:col-span-8">
            {FOOTER_SECTIONS.map((section) => (
              <div key={section.title}>
                <h2 className="text-xs font-bold tracking-wider text-gold uppercase">
                  {section.title}
                </h2>
                <ul className="mt-4 space-y-2.5">
                  {section.links.map((link) => (
                    <li key={link.label}>
                      {link.href ? (
                        <Link
                          href={link.href}
                          className="text-sm text-white/85 transition-colors hover:text-gold"
                        >
                          {link.label}
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 flex flex-col gap-3 border-t border-white/15 pt-6 text-xs text-white/75 sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} {BRANDING.name}. Developed by {BRANDING.developer}. All
            rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/privacy" className="hover:text-gold">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-gold">
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </Container>
    </footer>
  );
}
