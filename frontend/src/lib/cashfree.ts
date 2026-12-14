"use client";

declare global {
  interface Window {
    Cashfree?: (config: { mode: "sandbox" | "production" }) => {
      checkout: (options: {
        paymentSessionId: string;
        redirectTarget?: "_self" | "_blank" | "_modal";
      }) => Promise<{
        error?: { message?: string };
        redirect?: boolean;
        paymentDetails?: unknown;
      }>;
    };
  }
}

let sdkLoadPromise: Promise<void> | null = null;

export function loadCashfreeSdk(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Cashfree checkout is only available in the browser."));
  }
  if (window.Cashfree) {
    return Promise.resolve();
  }
  if (sdkLoadPromise) {
    return sdkLoadPromise;
  }

  sdkLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://sdk.cashfree.com/js/v3/cashfree.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => {
        sdkLoadPromise = null;
        reject(new Error("Could not load Cashfree Sandbox SDK."));
      });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      sdkLoadPromise = null;
      reject(new Error("Failed to load Cashfree v3 Checkout SDK."));
    };
    document.head.appendChild(script);
  });

  return sdkLoadPromise;
}

export async function openCashfreeSandboxCheckout(paymentSessionId: string): Promise<{
  error?: string;
  redirected?: boolean;
}> {
  await loadCashfreeSdk();
  if (!window.Cashfree) {
    throw new Error("Cashfree SDK did not initialize.");
  }
  const cashfree = window.Cashfree({ mode: "sandbox" });
  const res = await cashfree.checkout({
    paymentSessionId,
    redirectTarget: "_modal",
  });
  if (res.error) {
    return { error: res.error.message || "Payment was cancelled or failed." };
  }
  return { redirected: Boolean(res.redirect) };
}
