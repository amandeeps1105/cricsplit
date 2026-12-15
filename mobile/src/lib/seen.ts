import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Small things remembered on this phone only (like the website's localStorage): announcements closed on Home.
 * (The bell's "announcement seen" is kept by the database since 4z, so it no longer lives here.)
 */
const CLOSED = "cs-announcement-closed";

export async function closedAnnouncement(): Promise<string | null> {
  return AsyncStorage.getItem(CLOSED).catch(() => null);
}

export async function closeAnnouncement(id: string) {
  await AsyncStorage.setItem(CLOSED, id).catch(() => {});
}
