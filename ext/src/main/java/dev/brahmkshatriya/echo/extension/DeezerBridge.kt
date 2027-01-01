package dev.brahmkshatriya.echo.extension

import dev.brahmkshatriya.echo.common.clients.AlbumClient
import dev.brahmkshatriya.echo.common.clients.ArtistClient
import dev.brahmkshatriya.echo.common.clients.ExtensionClient
import dev.brahmkshatriya.echo.common.clients.FollowClient
import dev.brahmkshatriya.echo.common.clients.HomeFeedClient
import dev.brahmkshatriya.echo.common.clients.LibraryFeedClient
import dev.brahmkshatriya.echo.common.clients.LikeClient
import dev.brahmkshatriya.echo.common.clients.LyricsClient
import dev.brahmkshatriya.echo.common.clients.PlaylistClient
import dev.brahmkshatriya.echo.common.clients.PlaylistEditClient
import dev.brahmkshatriya.echo.common.clients.RadioClient
import dev.brahmkshatriya.echo.common.clients.SaveClient
import dev.brahmkshatriya.echo.common.clients.SearchFeedClient
import dev.brahmkshatriya.echo.common.clients.ShareClient
import dev.brahmkshatriya.echo.common.clients.TrackClient
import dev.brahmkshatriya.echo.common.models.Album
import dev.brahmkshatriya.echo.common.models.Artist
import dev.brahmkshatriya.echo.common.models.EchoMediaItem
import dev.brahmkshatriya.echo.common.models.Feed
import dev.brahmkshatriya.echo.common.models.Lyrics
import dev.brahmkshatriya.echo.common.models.Playlist
import dev.brahmkshatriya.echo.common.models.Radio
import dev.brahmkshatriya.echo.common.models.Shelf
import dev.brahmkshatriya.echo.common.models.Streamable
import dev.brahmkshatriya.echo.common.models.Track
import dev.brahmkshatriya.echo.common.settings.Setting
import dev.brahmkshatriya.echo.common.settings.Settings
import dev.brahmkshatriya.echo.extension.deezer.DeezerExtension

/**
 * Exposes the built-in Deezer metadata provider (merged from echo-deezer-extension)
 * as a normal Echo metadata extension, so the existing metadata routing works unchanged.
 */
internal class DeezerBridge(private val provider: DeezerExtension) : ExtensionClient,
    SearchFeedClient, HomeFeedClient, LibraryFeedClient, TrackClient,
    AlbumClient, ArtistClient, PlaylistClient, PlaylistEditClient,
    SaveClient, LikeClient, FollowClient, ShareClient, RadioClient, LyricsClient {

    override fun setSettings(settings: Settings) = provider.setSettings(settings)
    override suspend fun getSettingItems(): List<Setting> = provider.getSettingItems()

    override suspend fun loadSearchFeed(query: String): Feed<Shelf> = provider.loadSearchFeed(query)
    override suspend fun loadHomeFeed(): Feed<Shelf> = provider.loadHomeFeed()
    override suspend fun loadLibraryFeed(): Feed<Shelf> = provider.loadLibraryFeed()

    override suspend fun loadTrack(track: Track, isDownload: Boolean): Track =
        provider.loadTrack(track, isDownload)
    override suspend fun loadStreamableMedia(
        streamable: Streamable, isDownload: Boolean,
    ): Streamable.Media = provider.loadStreamableMedia(streamable, isDownload)
    override suspend fun loadFeed(track: Track): Feed<Shelf>? = provider.loadFeed(track)

    override suspend fun loadAlbum(album: Album): Album = provider.loadAlbum(album)
    override suspend fun loadTracks(album: Album): Feed<Track>? = provider.loadTracks(album)
    override suspend fun loadFeed(album: Album): Feed<Shelf>? = provider.loadFeed(album)

    override suspend fun loadArtist(artist: Artist): Artist = provider.loadArtist(artist)
    override suspend fun loadFeed(artist: Artist): Feed<Shelf> = provider.loadFeed(artist)

    override suspend fun loadPlaylist(playlist: Playlist): Playlist = provider.loadPlaylist(playlist)
    override suspend fun loadTracks(playlist: Playlist): Feed<Track> = provider.loadTracks(playlist)
    override suspend fun loadFeed(playlist: Playlist): Feed<Shelf>? = provider.loadFeed(playlist)

    override suspend fun moveTrackInPlaylist(
        playlist: Playlist, tracks: List<Track>, fromIndex: Int, toIndex: Int,
    ) = provider.moveTrackInPlaylist(playlist, tracks, fromIndex, toIndex)

    override suspend fun removeTracksFromPlaylist(
        playlist: Playlist, tracks: List<Track>, indexes: List<Int>,
    ) = provider.removeTracksFromPlaylist(playlist, tracks, indexes)

    override suspend fun addTracksToPlaylist(
        playlist: Playlist, tracks: List<Track>, index: Int, new: List<Track>,
    ) = provider.addTracksToPlaylist(playlist, tracks, index, new)

    override suspend fun createPlaylist(title: String, description: String?): Playlist =
        provider.createPlaylist(title, description)

    override suspend fun deletePlaylist(playlist: Playlist) = provider.deletePlaylist(playlist)

    override suspend fun editPlaylistMetadata(
        playlist: Playlist, title: String, description: String?,
    ) = provider.editPlaylistMetadata(playlist, title, description)

    override suspend fun listEditablePlaylists(track: Track?): List<Pair<Playlist, Boolean>> =
        provider.listEditablePlaylists(track)

    override suspend fun isItemSaved(item: EchoMediaItem): Boolean = provider.isItemSaved(item)
    override suspend fun saveToLibrary(item: EchoMediaItem, shouldSave: Boolean) =
        provider.saveToLibrary(item, shouldSave)

    override suspend fun isItemLiked(item: EchoMediaItem): Boolean = provider.isItemLiked(item)
    override suspend fun likeItem(item: EchoMediaItem, shouldLike: Boolean) =
        provider.likeItem(item, shouldLike)

    override suspend fun isFollowing(item: EchoMediaItem): Boolean = provider.isFollowing(item)
    override suspend fun followItem(item: EchoMediaItem, shouldFollow: Boolean) =
        provider.followItem(item, shouldFollow)
    override suspend fun getFollowersCount(item: EchoMediaItem): Long? =
        provider.getFollowersCount(item)

    override suspend fun onShare(item: EchoMediaItem): String = provider.onShare(item)

    override suspend fun radio(item: EchoMediaItem, context: EchoMediaItem?): Radio =
        provider.radio(item, context)
    override suspend fun loadRadio(radio: Radio): Radio = provider.loadRadio(radio)
    override suspend fun loadTracks(radio: Radio): Feed<Track> = provider.loadTracks(radio)

    override suspend fun searchTrackLyrics(clientId: String, track: Track): Feed<Lyrics> =
        provider.searchTrackLyrics(clientId, track)
    override suspend fun loadLyrics(lyrics: Lyrics): Lyrics = provider.loadLyrics(lyrics)
}
