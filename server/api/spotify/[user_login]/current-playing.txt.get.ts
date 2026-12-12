import { and, desc, eq } from "drizzle-orm";

export default defineEventHandler(async (event) => {
  const { user_login } = getRouterParams(event);

  const connection = await db.select({
    id_user: tables.connections.id_user,
    client_id: tables.connections.client_id,
    client_secret: tables.connections.client_secret,
    refresh_token: tables.connections.refresh_token
  }).from(tables.connections).leftJoin(tables.users,
    eq(tables.connections.id_user, tables.users.id_user)
  ).where(and(
    eq(tables.connections.type, "spotify"),
    eq(tables.users.user_login, user_login!)
  )).get();

  if (!connection) throw createError({ status: ErrorCode.NOT_FOUND, message: "Spotify connection not found" });

  const spotifyAPI = new Spotify({
    client: connection.client_id,
    secret: connection.client_secret
  });

  const today = Date.now();

  const spotifyTokens = await spotifyAPI.refreshToken(connection.refresh_token);
  if (!spotifyTokens) throw createError({ status: ErrorCode.BAD_REQUEST, message: "Failed to get Spotify access token" });
  if (spotifyTokens.refresh_token && spotifyTokens.refresh_token !== connection.refresh_token) {
    await db.update(tables.connections).set({
      refresh_token: spotifyTokens.refresh_token,
      updated_at: today
    }).where(and(
      eq(tables.connections.id_user, connection.id_user),
      eq(tables.connections.type, "spotify")
    )).run();
  }

  const playback = await spotifyAPI.getCurrentlyPlaying();
  const track = playback?.item;

  if (!track || track.type !== "track") return "There is currently no song playing.";

  const request = await db.select({
    user_requested: tables.songlists.user_requested
  }).from(tables.songlists).where(and(
    eq(tables.songlists.user_login, user_login!),
    eq(tables.songlists.track_id, track.id)
  )).orderBy(desc(tables.songlists.id)).get();

  const requester = request ? ` | requested by @${request.user_requested}` : "";
  const currentlyPlayingText = `${track.artists.map(artist => artist.name).join(", ")} - ${track.name}${requester}`;
  return currentlyPlayingText;
});
