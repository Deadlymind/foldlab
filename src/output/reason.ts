import { t } from "@/i18n";

/**
 * What went wrong, in the language of the reader. Only this app throws plain
 * errors. What a browser has to say is in English and for programmers, so it
 * is left out.
 */
export const reasonOf = (error: unknown): string | undefined => (error instanceof Error && error.constructor === Error ? t(error.message) : undefined);
