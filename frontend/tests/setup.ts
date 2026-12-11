import "@testing-library/jest-dom/vitest";
import React from "react";
import { vi } from "vitest";

vi.mock("next/image", () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean }) => {
    const { priority: omitPriority, ...rest } = props;
    void omitPriority;
    return React.createElement("img", { ...rest, alt: rest.alt ?? "" });
  },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));
