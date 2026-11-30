<script setup lang="ts">
const { user_login } = useRoute().params;
// Replacing the cursor object lets the watcher retry the same ID.
const cursor = shallowRef<{ id: string }>();
const { data: songslist, error, status } = await useFetch(`/api/spotify/songslist/${user_login}`, {
  query: { cursor: computed(() => cursor.value?.id) },
  watch: [cursor]
});

if (error.value) {
  throw createError({
    statusCode: error.value.statusCode,
    message: error.value.data?.message ?? error.value.message,
    fatal: true
  });
}

const currentlyPlaying = songslist.value?.currently_playing;
const nextTrack = songslist.value?.next_in_queue;
const loadedTracks = ref([...(songslist.value?.list ?? [])]);
const nextCursor = ref(songslist.value?.next_cursor ?? null);

const tracks = computed(() => {
  let playing = false;

  return loadedTracks.value.map((track, i, list) => {
    playing = track.track_id === currentlyPlaying?.track_id && !playing
      && (i === 0 || list[i - 1]?.track_id === nextTrack);
    return { ...track, playing };
  });
});

watch([songslist, status], ([batch, fetchStatus]) => {
  if (fetchStatus !== "success" || !batch || cursor.value?.id !== nextCursor.value) return;

  loadedTracks.value.push(...batch.list);
  nextCursor.value = batch.next_cursor;
});

const loadMore = () => {
  if (!nextCursor.value || status.value === "pending") return;

  cursor.value = { id: nextCursor.value };
};

const openTrack = (track_id: string) => {
  window.open(`https://open.spotify.com/track/${track_id}`, "_blank");
};
</script>

<template>
  <main class="py-4">
    <h1 class="mb-4">Songslist: @{{ user_login }}</h1>
    <div class="row flex-gap-1">
      <div class="col-lg-12">
        <div class="card rounded-4 border border-2 mb-3 overflow-hidden">
          <div class="card-header bg-primary">
            <p class="m-0 text-dark fw-bold">Currently playing</p>
          </div>
          <div class="card-body bg-body-secondary">
            <div
              v-if="currentlyPlaying"
              class="d-flex p-3"
              role="button"
              @click="openTrack(currentlyPlaying.track_id)"
            >
              <img
                :src="currentlyPlaying.image.url"
                alt="Album cover"
                class="rounded-4 shadow"
                style="width: 100px; height: 100px;"
              >
              <div class="ms-3">
                <h2 class="m-0 text-body-emphasis">{{ currentlyPlaying.track_name }}</h2>
                <p class="m-0">{{ currentlyPlaying.track_artists }}</p>
              </div>
            </div>
            <div v-else class="d-flex p-3 h-100" style="height: 100px;">
              <div class="bg-body rounded-4 shadow" style="width: 100px; height: 100px;" />
              <div class="ms-3">
                <h2 class="m-0 text-body-emphasis">Nothing playing</h2>
              </div>
            </div>
          </div>
        </div>
        <div class="card border border-2 rounded-4 overflow-hidden">
          <div class="card-header bg-primary">
            <p class="m-0 text-dark fw-bold">Next in queue</p>
          </div>
          <div class="card-body p-0">
            <table class="table table-striped table-hover mb-0">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Artist</th>
                  <th>User</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="track in tracks"
                  :key="track.id"
                  :class="{ 'table-success': track.playing }"
                  role="button"
                  @click="openTrack(track.track_id)"
                >
                  <td>{{ track.track_name }}</td>
                  <td>{{ track.track_artists }}</td>
                  <td>{{ track.user_requested }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="nextCursor" class="card-footer text-center">
            <p v-if="status === 'error'" class="text-danger mb-2" role="alert">Could not load more songs.</p>
            <button
              type="button"
              class="btn btn-outline-primary"
              :disabled="status === 'pending'"
              @click="loadMore"
            >
              {{ status === 'pending' ? "Loading..." : "Load more" }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>
