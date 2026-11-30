import { and, desc, eq, lt } from "drizzle-orm";

const batchSize = 10;

export default defineEventHandler(async (event) => {
  const { user_login } = getRouterParams(event);
  const { cursor } = getQuery(event);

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

  const songs = tables.songlists;
  const list = await db.select().from(songs).where(and(
    eq(songs.user_login, user_login!),
    cursor !== undefined ? lt(songs.id, Number(cursor)) : undefined
  )).orderBy(desc(songs.id)).limit(batchSize).all();

  const lastSong = list.at(-1);
  const next_cursor = lastSong && list.length === batchSize ? String(lastSong.id) : null;

  if (cursor !== undefined) return { list, next_cursor, currently_playing: null, next_in_queue: null };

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

  const queue = await spotifyAPI.getQueue();

  const currently_playing = (!queue || !queue.currently_playing) ? null : {
    track_id: queue.currently_playing.id,
    track_name: queue.currently_playing.name,
    track_artists: queue.currently_playing.artists.map(artist => artist.name).join(", "),
    image: {
      url: queue.currently_playing.album.images[0]!.url,
      width: queue.currently_playing.album.images[0]!.width,
      height: queue.currently_playing.album.images[0]!.height
    }
  };

  const next_in_queue = queue?.queue[0]?.id ?? null;

  return { list, next_cursor, currently_playing, next_in_queue };
});
