"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { submitContactInquiry } from "@/services/public.service";

export function ContactInquiryForm() {
  const [senderName, setSenderName] = useState("");
  const [senderEmail, setSenderEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inquiryRef, setInquiryRef] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (senderName.trim().length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!senderEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (subject.trim().length < 3) {
      setError("Please provide a short subject (at least 3 characters).");
      return;
    }
    if (message.trim().length < 10) {
      setError("Please enter a message of at least 10 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitContactInquiry({
        sender_name: senderName.trim(),
        sender_email: senderEmail.trim(),
        subject: subject.trim(),
        message: message.trim(),
        website,
      });
      setInquiryRef(result.inquiry_ref);
      setSenderName("");
      setSenderEmail("");
      setSubject("");
      setMessage("");
      setWebsite("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to send your inquiry right now. Please try again later."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Send an Inquiry</CardTitle>
      </CardHeader>
      <CardContent>
        {inquiryRef ? (
          <div className="space-y-4 rounded-xl border border-forest/30 bg-forest/5 p-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-forest" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-ink">Inquiry Received</h3>
                <p className="text-sm text-secondary-ink">
                  Your message has been recorded in OoruNodi&apos;s inquiry queue.
                </p>
                <p className="text-xs font-semibold text-forest">
                  Reference ID: <span className="font-mono">{inquiryRef}</span>
                </p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setInquiryRef(null)}>
              Send Another Inquiry
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-cultural/30 bg-cultural/5 p-3.5 text-sm text-cultural"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Honeypot field hidden from human visitors */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor="contact-website">Website</label>
              <input
                id="contact-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Full Name"
                name="sender_name"
                required
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Your full name"
              />
              <Input
                label="Email Address"
                name="sender_email"
                type="email"
                required
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>

            <Input
              label="Subject"
              name="subject"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Question about Karnataka destination listing or business onboarding"
            />

            <div className="space-y-1.5">
              <label htmlFor="contact-message" className="block text-sm font-semibold text-ink">
                Message
              </label>
              <textarea
                id="contact-message"
                name="message"
                rows={5}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share your tourism question, feedback, or business onboarding query..."
                className="w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm text-ink focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/20"
              />
            </div>

            <Button type="submit" variant="primary" disabled={submitting} className="w-full sm:w-auto">
              <Send className="size-4" />
              {submitting ? "Sending Inquiry..." : "Submit Inquiry"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
