export const SOCIAL_PLATFORMS = [
  { key: "instagram", label: "Instagram", host: "instagram.com" },
  { key: "tiktok", label: "TikTok", host: "tiktok.com" },
  { key: "x", label: "X", host: "x.com" },
  { key: "facebook", label: "Facebook", host: "facebook.com" },
] as const;
export type SocialKey = typeof SOCIAL_PLATFORMS[number]["key"];
export type SocialLinks = Record<SocialKey, string>;

export function validSocialUrl(value: string, platform: SocialKey): boolean {
  if (!value) return true;
  try {
    const url = new URL(value);
    const host = SOCIAL_PLATFORMS.find((p) => p.key === platform)!.host;
    const allowed = [host, ...(platform === "x" ? ["twitter.com"] : [])];
    return value.length <= 500 && url.protocol === "https:" && !url.username && !url.password &&
      allowed.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
  } catch { return false; }
}
