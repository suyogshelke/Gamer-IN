import { createContext, useContext, useState, useCallback } from 'react';
import MediaPlayModal from '../components/MediaPlayModal.jsx';
import SharePostModal from '../components/SharePostModal.jsx';

const MediaViewerContext = createContext(null);

/**
 * Global provider for the Telegram Desktop-inspired adaptive media Play Box
 * and unified Share-to-Chat modal. Callable from Feeds, Explore, Clips, Profile,
 * PostDetails, and Chats.
 */
export function MediaViewerProvider({ children }) {
  const [viewerState, setViewerState] = useState(null); // { post, index, startTime, onBookmarkSync }
  const [sharePost, setSharePost] = useState(null);

  const openMedia = useCallback(({ post, index = 0, startTime = 0, onBookmarkSync } = {}) => {
    if (!post) return;
    setSharePost(null);
    setViewerState({ post, index, startTime, onBookmarkSync });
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
          post={viewerState.post}
          initialIndex={viewerState.index}
          startTime={viewerState.startTime}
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
