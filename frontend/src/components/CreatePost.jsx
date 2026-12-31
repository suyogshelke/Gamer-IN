import { useState, useRef, useEffect } from 'react';
import Avatar from './Avatar.jsx';
import Icon, { PlatformIcon } from './Icon.jsx';
import { postsApi, gamesApi, chatsApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { PLATFORMS } from '../utils/constants.js';
import { useDebounce } from '../hooks/useAsync.js';

const MAX_MEDIA = 4;
const MAX_LEN = 2000;

/**
 * Post composer supporting:
 *  - Public vs. Followers-Only visibility selector
 *  - Real-time upload progress % bar for large clips
 *  - @mention autocomplete powered by indexed backend search
 *  - Interactive Polls (2-4 options with expiry)
 */
export default function CreatePost({ communityId, communityName, onCreated, placeholder }) {
  const { user } = useAuth();
  const toast = useToast();
  const fileRef = useRef(null);
  const textRef = useRef(null);

  const [content, setContent] = useState('');
  const [files, setFiles] = useState([]); // { file, url, type }
  const [platform, setPlatform] = useState('');
  const [visibility, setVisibility] = useState(communityId ? 'community' : 'public');
  const [game, setGame] = useState(null);
  const [gameQuery, setGameQuery] = useState('');
  const [gameResults, setGameResults] = useState([]);
  const [showGamePicker, setShowGamePicker] = useState(false);

  // @mention autocomplete state
  const [mentionMatch, setMentionMatch] = useState(null); // { query, start, end }
  const [mentionUsers, setMentionUsers] = useState([]);

  // Poll builder state
  const [showPoll, setShowPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [pollHours, setPollHours] = useState(24);

  const [busy, setBusy] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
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

  useEffect(() => {
    if (!mentionMatch?.query) {
      setMentionUsers([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await chatsApi.searchUsers(mentionMatch.query, { limit: 6 }, controller.signal);
        if (!controller.signal.aborted) setMentionUsers(res.items || []);
      } catch {
        if (!controller.signal.aborted) setMentionUsers([]);
      }
    }, 140);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mentionMatch?.query]);

  const detectMention = (text, caretPos) => {
    const pos = typeof caretPos === 'number' ? caretPos : text.length;
    const prefix = text.slice(0, pos);
    const m = prefix.match(/(?:^|\s)@([a-zA-Z0-9_]{1,20})$/);
    if (!m) {
      setMentionMatch(null);
      return;
    }
    const query = m[1];
    const start = pos - query.length - 1; // index of '@'
    setMentionMatch({ query, start, end: pos });
  };

  const insertMention = (username) => {
    if (!mentionMatch) return;
    const before = content.slice(0, mentionMatch.start);
    const after = content.slice(mentionMatch.end);
    const next = `${before}@${username} ${after}`;
    setContent(next);
    setMentionMatch(null);
    setMentionUsers([]);
    setTimeout(() => {
      const el = textRef.current;
      if (el) {
        el.focus();
        const cursor = before.length + username.length + 2;
        el.setSelectionRange(cursor, cursor);
      }
    }, 0);
  };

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
    if (!communityId) setVisibility('public');
    setGame(null);
    setGameQuery('');
    setShowGamePicker(false);
    setMentionMatch(null);
    setMentionUsers([]);
    setShowPoll(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollHours(24);
    setUploadPct(0);
    if (textRef.current) textRef.current.style.height = 'auto';
  };

  const submit = async () => {
    const cleanOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (showPoll) {
      if (!pollQuestion.trim()) return toast.error('Enter a poll question');
      if (cleanOptions.length < 2) return toast.error('Poll requires at least 2 options');
    }
    if (!content.trim() && !files.length && !showPoll) {
      toast.error('Write something, attach media, or create a poll');
      return;
    }

    setBusy(true);
    setUploadPct(files.length ? 1 : 0);
    try {
      const form = new FormData();
      form.append('content', content.trim());
      if (platform) form.append('platform', platform);
      if (game) form.append('gameId', game._id);
      if (communityId) {
        form.append('communityId', communityId);
      } else {
        form.append('visibility', visibility);
      }
      if (showPoll) {
        form.append(
          'poll',
          JSON.stringify({
            question: pollQuestion.trim(),
            options: cleanOptions,
            expiresHours: pollHours,
          })
        );
      }
      files.forEach((f) => form.append('media', f.file));

      const { post } = await postsApi.create(form, (ev) => {
        if (ev?.total) {
          setUploadPct(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
        }
      });
      toast.success('Posted!');
      reset();
      onCreated?.(post);
    } catch (err) {
      toast.error(err.message || 'Could not post');
    } finally {
      setBusy(false);
      setUploadPct(0);
    }
  };

  if (!user) return null;
  const hasVideo = files.some((f) => f.type === 'video');

  return (
    <div className="composer">
      <div className="row gap-12" style={{ alignItems: 'flex-start' }}>
        <Avatar user={user} size={44} link={false} />
        <div className="grow" style={{ position: 'relative', minWidth: 0 }}>
          <textarea
            ref={textRef}
            className="composer-input"
            placeholder={placeholder || (communityName ? `Post in ${communityName}... (type @ to mention)` : "What did you play today? (type @ to mention)")}
            value={content}
            maxLength={MAX_LEN}
            onChange={(e) => {
              setContent(e.target.value);
              autoGrow(e.target);
              detectMention(e.target.value, e.target.selectionStart);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && mentionUsers.length) {
                setMentionMatch(null);
              }
            }}
          />

          {/* Live @mention autocomplete dropdown */}
          {mentionMatch && mentionUsers.length > 0 && (
            <div
              className="card"
              style={{
                position: 'relative',
                zIndex: 15,
                marginTop: 6,
                padding: 6,
                maxWidth: 320,
              }}
            >
              <div className="text-xs dim" style={{ padding: '2px 8px 4px' }}>Mention gamer</div>
              {mentionUsers.map((u) => (
                <button
                  key={u._id}
                  type="button"
                  className="btn btn-ghost btn-sm btn-block"
                  style={{ justifyContent: 'flex-start', gap: 8 }}
                  onClick={() => insertMention(u.username)}
                >
                  <Avatar user={u} size={22} link={false} presence={false} />
                  <span className="nowrap" style={{ fontWeight: 600 }}>{u.displayName || u.username}</span>
                  <span className="text-xs dim">@{u.username}</span>
                </button>
              ))}
            </div>
          )}

          {/* Poll Builder */}
          {showPoll && (
            <div className="card card-pad mt-12" style={{ background: 'var(--bg-2)' }}>
              <div className="spread mb-8">
                <b className="text-sm">Create Gaming Poll</b>
                <button type="button" className="btn-ghost text-xs dim" onClick={() => setShowPoll(false)}>Remove</button>
              </div>
              <input
                className="input mb-8"
                maxLength={160}
                placeholder="Ask a question (e.g. Best Valorant map this act?)"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
              />
              <div className="col gap-6 mb-8">
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="row gap-6">
                    <input
                      className="input grow"
                      style={{ padding: '7px 10px', fontSize: 13 }}
                      maxLength={60}
                      placeholder={`Option ${idx + 1}`}
                      value={opt}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPollOptions((prev) => prev.map((x, i) => (i === idx ? val : x)));
                      }}
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                        style={{ color: 'var(--danger)' }}
                      >
                        <Icon name="close" size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="spread wrap gap-8">
                {pollOptions.length < 4 ? (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setPollOptions((prev) => [...prev, ''])}
                  >
                    + Add option
                  </button>
                ) : <span />}
                <div className="row gap-6 text-xs dim">
                  <span>Duration:</span>
                  <select
                    className="select"
                    style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }}
                    value={pollHours}
                    onChange={(e) => setPollHours(Number(e.target.value))}
                  >
                    <option value={1}>1 hour</option>
                    <option value={6}>6 hours</option>
                    <option value={24}>24 hours</option>
                    <option value={72}>3 days</option>
                    <option value={168}>7 days</option>
                  </select>
                </div>
              </div>
            </div>
          )}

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

          {/* Upload Progress Bar */}
          {busy && files.length > 0 && (
            <div className="mt-12">
              <div className="spread text-xs dim mb-4">
                <span>
                  {uploadPct < 99 ? `Uploading media… ${uploadPct}%` : hasVideo ? 'Optimizing clip & thumbnail…' : 'Finalizing post…'}
                </span>
                <span>{uploadPct}%</span>
              </div>
              <div className="level-bar">
                <div className="level-fill" style={{ width: `${uploadPct}%` }} />
              </div>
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
            <div className="composer-tool-group">
              <button className="composer-tool" type="button" onClick={() => fileRef.current?.click()} disabled={files.length >= MAX_MEDIA}>
                <Icon name="image" size={16} /> Media
              </button>
              <button className={`composer-tool ${showPoll ? 'chip-accent' : ''}`} type="button" onClick={() => setShowPoll((v) => !v)}>
                <Icon name="filter" size={15} /> Poll
              </button>
              <button className="composer-tool" type="button" onClick={() => setShowGamePicker((v) => !v)}>
                <Icon name="gamepad" size={16} /> Game
              </button>
              <select
                className="select composer-select"
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                aria-label="Platform tag"
              >
                <option value="">Platform</option>
                {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>

              {!communityId && (
                <select
                  className="select composer-select"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                  aria-label="Post visibility"
                >
                  <option value="public">Public</option>
                  <option value="followers">Followers</option>
                </select>
              )}
            </div>

            <div className="composer-submit-group">
              {content.length > MAX_LEN - 200 && (
                <span className="text-xs dim">{MAX_LEN - content.length}</span>
              )}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ minWidth: 74 }}
                onClick={submit}
                disabled={busy}
              >
                {busy ? (files.length ? `${uploadPct}%…` : 'Posting…') : 'Post'}
              </button>
            </div>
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
