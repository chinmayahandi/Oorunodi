import Link from "next/link";
import { MapPin } from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Container } from "@/components/common/Container";
import { Badge } from "@/components/ui/badge";
import { BRANDING } from "@/constants/branding";
import { FOOTER_SECTIONS, SOCIAL_LINKS_CONFIG } from "@/config/site";

export function Footer() {
  const configuredSocials = SOCIAL_LINKS_CONFIG.filter((item) => item.configured && item.href);

  return (
    <footer className="border-t border-border bg-deep-green text-white">
      <Container className="py-12 sm:py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand Summary */}
          <div className="space-y-4 lg:col-span-4">
            <OoruNodiBrand size="md" showKannada showTagline inverted />
            <p className="max-w-sm text-sm leading-relaxed text-white/80">
              {BRANDING.fullTitle} empowering authentic local stays, heritage experiences, rural
              tourism, and small tourism enterprises across {BRANDING.regionScope}.
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-gold">
              <MapPin className="size-3.5" />
              <span>Initial Scope: {BRANDING.regionScope}</span>
            </div>

            {/* Social Media Configuration Slot */}
            <div className="pt-2">
              <p className="text-xs font-semibold tracking-wider text-white/70 uppercase">
                Social Channels
              </p>
              {configuredSocials.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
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
                <p className="mt-1.5 text-xs text-white/65">
                  Official channels are configured in{" "}
                  <code className="font-mono text-white/85">SOCIAL_LINKS_CONFIG</code> and will be
                  linked upon public launch.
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
                      {link.upcoming || !link.href ? (
                        <span
                          aria-disabled="true"
                          className="inline-flex items-center gap-2 text-sm text-white/55"
                        >
                          <span>{link.label}</span>
                        </span>
                      ) : (
                        <Link
                          href={link.href}
                          className="text-sm text-white/85 transition-colors hover:text-gold"
                        >
                          {link.label}
                        </Link>
                      )}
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
            &copy; {new Date().getFullYear()} {BRANDING.name} ({BRANDING.kannadaName}). Developed by{" "}
            {BRANDING.developer}.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="gold">{BRANDING.phase}</Badge>
          </div>
        </div>
      </Container>
    </footer>
  );
}
