import { focusManager, QueryClient } from "@tanstack/react-query";
import { AppState, Platform } from "react-native";

/**
 * Screen data (TanStack Query). Each screen's data is refreshed when the app comes
 * back to the front, on pull-to-refresh, and after a change that affects it.
 * Nothing is kept on the phone between launches yet.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: true },
    mutations: { retry: 0 },
  },
});

// "Window focus" on a phone = the app coming back to the foreground.
if (Platform.OS !== "web") {
  focusManager.setEventListener((handleFocus) => {
    const sub = AppState.addEventListener("change", (state) => handleFocus(state === "active"));
    return () => sub.remove();
  });
}

/** The query keys, so a change can refresh exactly the screens it affects. */
export const keys = {
  home: ["home"] as const,
  teams: ["teams"] as const,
  team: (id: string) => ["team", id] as const,
  squad: (id: string) => ["squad", id] as const,
  profile: ["profile"] as const,
  bell: ["bell"] as const,
  notifications: ["notifications"] as const,
  access: ["access"] as const,
  managesTeam: ["managesTeam"] as const,
  newMatch: (teamId: string) => ["newMatch", teamId] as const,
  chooser: ["chooser"] as const,
  match: (id: string) => ["match", id] as const,
  paymentsTab: ["paymentsTab"] as const,
  pay: (teamId: string) => ["pay", teamId] as const,
  teamPayments: (teamId: string) => ["teamPayments", teamId] as const,
};

/** After a match changed: the match, its team (and Home, the lists). */
export function refreshMatch(matchId: string, teamId: string) {
  return Promise.all([queryClient.invalidateQueries({ queryKey: keys.match(matchId) }), refreshTeam(teamId)]);
}

/** After something changed in a team: that team, its squad, the lists and Home. */
export function refreshTeam(teamId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.team(teamId) }),
    queryClient.invalidateQueries({ queryKey: keys.squad(teamId) }),
    queryClient.invalidateQueries({ queryKey: keys.teams }),
    queryClient.invalidateQueries({ queryKey: keys.home }),
    queryClient.invalidateQueries({ queryKey: keys.pay(teamId) }),
    queryClient.invalidateQueries({ queryKey: keys.teamPayments(teamId) }),
    queryClient.invalidateQueries({ queryKey: keys.paymentsTab }),
    queryClient.invalidateQueries({ queryKey: ["match"] }),
    queryClient.invalidateQueries({ queryKey: keys.managesTeam }),
    queryClient.invalidateQueries({ queryKey: keys.chooser }),
  ]);
}
