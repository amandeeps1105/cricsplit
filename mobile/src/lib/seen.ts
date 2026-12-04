import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Small things remembered on this phone only (like the website's localStorage):
 * the newest announcement seen on Notifications (for the bell) and announcements
 * closed on Home.
 */
const BELL_SEEN = "cs-bell-seen";
const CLOSED = "cs-announcement-closed";

export async function announcementSeenAt(): Promise<string | null> {
  return AsyncStorage.getItem(BELL_SEEN).catch(() => null);
}

/** The bell drops its +1 on this phone (the database side is markAnnouncementsSeenEverywhere in actions). */
export async function markAnnouncementsSeen(newest: string | null) {
  if (newest) await AsyncStorage.setItem(BELL_SEEN, newest).catch(() => {});
}

export async function closedAnnouncement(): Promise<string | null> {
  return AsyncStorage.getItem(CLOSED).catch(() => null);
}

export async function closeAnnouncement(id: string) {
  await AsyncStorage.setItem(CLOSED, id).catch(() => {});
}
