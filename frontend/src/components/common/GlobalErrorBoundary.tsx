"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";

import { OoruNodiBrand } from "@/components/branding/OoruNodiBrand";
import { Container } from "@/components/common/Container";
import { Button } from "@/components/ui/button";
import { STANDARD_ERROR_MESSAGES } from "@/lib/error-handler";
import { devLogger } from "@/utils/logger";

interface GlobalErrorBoundaryState {
  hasError: boolean;
}

export class GlobalErrorBoundary extends React.Component<
  { children: React.ReactNode },
  GlobalErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): GlobalErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    devLogger.error("Client error boundary caught failure", {
      name: error.name,
      componentStack: info.componentStack?.slice(0, 200),
    });
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAF9] py-16">
        <Container size="narrow" className="flex flex-col items-center text-center">
          <OoruNodiBrand size="md" />
          <div className="mt-8 w-full max-w-lg rounded-2xl border border-border bg-white p-8 shadow-xs">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-cultural/10 text-cultural">
              <AlertTriangle className="size-7" />
            </div>
            <h1 className="mt-5 text-2xl font-bold text-[#172B24]">Something went wrong</h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {STANDARD_ERROR_MESSAGES.unexpected}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button
                variant="primary"
                onClick={() => this.setState({ hasError: false })}
              >
                <RefreshCw className="size-4" />
                Try Again
              </Button>
              <Button variant="secondary" asChild>
                <Link href="/">
                  <Home className="size-4" />
                  Return Home
                </Link>
              </Button>
            </div>
          </div>
        </Container>
      </div>
    );
  }
}
