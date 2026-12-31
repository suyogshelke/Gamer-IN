import { createContext, useContext, useState, useCallback } from 'react';
import MediaPlayModal from '../components/MediaPlayModal.jsx';
import SharePostModal from '../components/SharePostModal.jsx';

const MediaViewerContext = createContext(null);

/**
 * Global provider for the Telegram Desktop-inspired adaptive media Play Box
 * (with Reels Next/Prev Playlist navigation) and unified Share-to-Chat modal.
 */
export function MediaViewerProvider({ children }) {
  const [viewerState, setViewerState] = useState(null); // { post, index, startTime, playlist, onBookmarkSync }
  const [sharePost, setSharePost] = useState(null);

  const openMedia = useCallback(({ post, index = 0, startTime = 0, playlist = null, onBookmarkSync } = {}) => {
    if (!post) return;
    setSharePost(null);
    const validPlaylist = Array.isArray(playlist)
      ? playlist.filter((p) => p && Array.isArray(p.media) && p.media.length > 0)
      : null;
    setViewerState({ post, index, startTime, playlist: validPlaylist, onBookmarkSync });
  }, []);

  const selectPlaylistPost = useCallback((nextPost) => {
    if (!nextPost) return;
    setViewerState((prev) => (prev ? { ...prev, post: nextPost, index: 0, startTime: 0 } : null));
  }, []);

  const closeMedia = useCallback(() => setViewerState(null), []);

  const openShare = useCallback((post) => {
    if (!post) return;
    setSharePost(post);
  }, []);

  const closeShare = useCallback(() => setSharePost(null), []);

  return (
    <MediaViewerContext.Provider value={{ openMedia, closeMedia, openShare, closeShare }}>
      {children}
      {viewerState && (
        <MediaPlayModal
          key={viewerState.post?._id || viewerState.post?.media?.[0]?.url}
          post={viewerState.post}
          initialIndex={viewerState.index}
          startTime={viewerState.startTime}
          playlist={viewerState.playlist || []}
          onSelectPlaylistPost={selectPlaylistPost}
          onClose={closeMedia}
          onBookmarkSync={viewerState.onBookmarkSync}
        />
      )}
      {sharePost && <SharePostModal post={sharePost} onClose={closeShare} />}
    </MediaViewerContext.Provider>
  );
}

export function useMediaViewer() {
  const ctx = useContext(MediaViewerContext);
  if (!ctx) {
    return {
      openMedia: () => {},
      closeMedia: () => {},
      openShare: () => {},
      closeShare: () => {},
    };
  }
  return ctx;
}
