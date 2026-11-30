const SUPPORT_WHATSAPP_DEFAULT = "819082272250";
const SUPPORT_WHATSAPP_FEMALE = "201555277198";

/**
 * True for the live classroom page (`/session/<booking>`), given a path without
 * its locale prefix. The room's own controls fill the foot of that page, so
 * nothing may float over it. Sub-pages such as the recordings list are not the
 * classroom.
 */
export function isClassroomPath(pathname: string): boolean {
  return /^\/session\/[^/]+\/?$/.test(pathname);
}

/** Support WhatsApp link; female users are directed to the female support line. */
export function supportWhatsAppUrl(gender?: string): string {
  const number = gender === "female" ? SUPPORT_WHATSAPP_FEMALE : SUPPORT_WHATSAPP_DEFAULT;
  return `https://wa.me/${number}`;
}
