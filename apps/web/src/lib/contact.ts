/** `tel:` link for a configured office number, or null when it is blank. */
export function telHref(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/[^0-9+]/g, '');
  return digits ? `tel:${digits}` : null;
}
