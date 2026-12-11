/**
 * Inject Cloudinary f_auto,q_auto delivery transforms on public tourism images
 * without mutating private authenticated URLs or external URLs.
 */
export function optimizeCloudinaryUrl(
  url: string | null | undefined,
  width = 1200
): string | null {
  if (!url) return null;
  if (!url.includes("res.cloudinary.com") || !url.includes("/image/upload/")) {
    return url;
  }
  const [prefix, rest] = url.split("/image/upload/", 2);
  if (!rest) return url;
  // Avoid double-applying transforms if already transformed
  if (rest.startsWith("f_auto") || rest.includes(",f_auto")) {
    return url;
  }
  return `${prefix}/image/upload/f_auto,q_auto,w_${width},c_limit/${rest}`;
}
