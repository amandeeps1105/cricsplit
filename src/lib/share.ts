import { APP } from "@/config/app";
import * as S from "@shared/share";

/** WhatsApp texts (shared with the mobile app in shared/share.ts), with this website's address. */
export const matchShareText = (opts: Parameters<typeof S.matchShareText>[1]) => S.matchShareText(APP.url, opts);
export const matchReminderText = (opts: Parameters<typeof S.matchReminderText>[1]) => S.matchReminderText(APP.url, opts);
export const reminderText = (opts: Parameters<typeof S.reminderText>[1]) => S.reminderText(APP.url, opts);
export const upiReminderText = (opts: Parameters<typeof S.upiReminderText>[1]) => S.upiReminderText(APP.url, opts);
export const inviteText = (opts: Parameters<typeof S.inviteText>[1]) => S.inviteText(APP.url, opts);
export const joinLinkText = (opts: Parameters<typeof S.joinLinkText>[1]) => S.joinLinkText(APP.url, opts);
export const availabilityText = (opts: Parameters<typeof S.availabilityText>[1]) => S.availabilityText(APP.url, opts);
export const joinLinkUrl = (code: string) => S.joinLinkUrl(APP.url, code);
export const waLink = S.waLink;
