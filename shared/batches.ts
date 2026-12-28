/** Lists of ids in small groups: the database sends at most 1,000 rows per question and doesn't say when it leaves some out (28 Dec 2026). */
export function batches<T>(items: T[], size = 20): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Only these teams' rows. The database hides other teams' rows anyway, but without this it checks every row in the app one by one.
 * Over 100 teams (the admin) the list would be too long for a web address, so it's left out.
 */
export function onlyTeams<Q>(query: Q, teamIds: string[]): Q {
  if (teamIds.length > 100) return query;
  return (query as unknown as { in(column: string, values: string[]): unknown }).in("team_id", teamIds) as Q;
}
