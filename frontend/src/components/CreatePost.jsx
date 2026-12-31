import { useState, useRef, useEffect } from 'react';
import Avatar from './Avatar.jsx';
import Icon, { PlatformIcon } from './Icon.jsx';
import { postsApi, gamesApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { PLATFORMS } from '../utils/constants.js';
import { useDebounce } from '../hooks/useAsync.js';

const MAX_MEDIA = 4;
const MAX_LEN = 2000;

/**
 * Post composer. Supports text, up to four image/video attachments, an
 * optional game tag and platform. `communityId` pins the post to a community
 * (used on community pages). Calls onCreated(post) with the fresh post.
 */
export default function CreatePost({ communityId, communityName, onCreated, placeholder }) {
  const { user } = useAuth();
  const toast = useToast();
  const fileRef = useRef(null);
  const textRef = useRef(null);

  const [content, setContent] = useState('');
  const [files, setFiles] = useState([]); // { file, url, type }
  const [platform, setPlatform] = useState('');
  const [game, setGame] = useState(null);
  const [gameQuery, setGameQuery] = useState('');
  const [gameResults, setGameResults] = useState([]);
  const [showGamePicker, setShowGamePicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const debouncedQuery = useDebounce(gameQuery, 250);

  useEffect(() => {
    let active = true;
    if (showGamePicker && debouncedQuery.trim().length >= 1) {
      gamesApi.list({ search: debouncedQuery, limit: 6 })
        .then((data) => active && setGameResults(data.items || []))
        .catch(() => {});
    } else {
      setGameResults([]);
    }
    return () => { active = false; };
  }, [debouncedQuery, showGamePicker]);

  const autoGrow = (el) => {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 260)}px`;
  };

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList).slice(0, MAX_MEDIA - files.length);
    const mapped = incoming.map((file) => ({
      file,
      url: URL.createObjectURL(file),
      type: file.type.startsWith('video') ? 'video' : 'image',
    }));
    setFiles((prev) => [...prev, ...mapped].slice(0, MAX_MEDIA));
  };

  const removeFile = (idx) => {
    setFiles((prev) => {
      URL.revokeObjectURL(prev[idx].url);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const reset = () => {
    files.forEach((f) => URL.revokeObjectURL(f.url));
    setContent('');
    setFiles([]);
    setPlatform('');
    setGame(null);
    setGameQuery('');
    setShowGamePicker(false);
    if (textRef.current) textRef.current.style.height = 'auto';
  };

  const submit = async () => {
    if (!content.trim() && !files.length) {
      toast.error('Write something or attach a screenshot');
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append('content', content.trim());
      if (platform) form.append('platform', platform);
      if (game) form.append('gameId', game._id);
      if (communityId) form.append('communityId', communityId);
      files.forEach((f) => form.append('media', f.file));

      const { post } = await postsApi.create(form);
      toast.success('Posted!');
      reset();
      onCreated?.(post);
    } catch (err) {
      toast.error(err.message || 'Could not post');
    } finally {
      setBusy(false);
    }
  };

  if (!user) return null;

  return (
    <div className="composer">
      <div className="row gap-12" style={{ alignItems: 'flex-start' }}>
        <Avatar user={user} size={44} link={false} />
        <div className="grow">
          <textarea
            ref={textRef}
            className="composer-input"
            placeholder={placeholder || (communityName ? `Post in ${communityName}...` : "What did you play today?")}
            value={content}
            maxLength={MAX_LEN}
            onChange={(e) => { setContent(e.target.value); autoGrow(e.target); }}
          />

          {files.length > 0 && (
            <div className={`post-media-grid ${files.length === 1 ? 'single' : ''}`} style={{ marginTop: 12, borderRadius: 'var(--r)', overflow: 'hidden' }}>
              {files.map((f, i) => (
                <div className="media-preview" key={i} style={{ margin: 0 }}>
                  {f.type === 'video' ? <video src={f.url} /> : <img src={f.url} alt="" />}
                  <button className="media-preview-remove" onClick={() => removeFile(i)} aria-label="Remove attachment">
                    <Icon name="close" size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {(game || platform) && (
            <div className="row gap-8 wrap mt-12">
              {game && (
                <span className="chip chip-accent">
                  <Icon name="gamepad" size={13} /> {game.shortName || game.title}
                  <button onClick={() => setGame(null)} style={{ marginLeft: 4, display: 'inline-flex' }} aria-label="Remove game"><Icon name="close" size={12} /></button>
                </span>
              )}
              {platform && (
                <span className="chip">
                  <PlatformIcon platform={platform} size={13} /> {platform}
                  <button onClick={() => setPlatform('')} style={{ marginLeft: 4, display: 'inline-flex' }} aria-label="Remove platform"><Icon name="close" size={12} /></button>
                </span>
              )}
            </div>
          )}

          {showGamePicker && (
            <div className="card card-pad mt-12">
              <input
                className="input"
                autoFocus
                placeholder="Search a game to tag..."
                value={gameQuery}
                onChange={(e) => setGameQuery(e.target.value)}
              />
              {gameResults.length > 0 && (
                <div className="mt-8 col gap-4">
                  {gameResults.map((g) => (
                    <button
                      key={g._id}
                      className="btn btn-ghost btn-sm"
                      style={{ justifyContent: 'flex-start' }}
                      onClick={() => { setGame(g); setShowGamePicker(false); setGameQuery(''); }}
                    >
                      <Icon name="gamepad" size={15} /> {g.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="composer-tools">
            <button className="composer-tool" onClick={() => fileRef.current?.click()} disabled={files.length >= MAX_MEDIA}>
              <Icon name="image" size={16} /> Media
            </button>
            <button className="composer-tool" onClick={() => setShowGamePicker((v) => !v)}>
              <Icon name="gamepad" size={16} /> Game
            </button>
            <select className="select" style={{ width: 'auto', padding: '6px 10px', fontSize: 13 }} value={platform} onChange={(e) => setPlatform(e.target.value)}>
              <option value="">Platform</option>
              {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>

            <div className="grow" />
            {content.length > MAX_LEN - 200 && (
              <span className="text-xs dim">{MAX_LEN - content.length}</span>
            )}
            <button className="btn btn-primary btn-sm" onClick={submit} disabled={busy}>
              {busy ? 'Posting…' : 'Post'}
            </button>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            multiple
            hidden
            onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }}
          />
        </div>
      </div>
    </div>
  );
}
