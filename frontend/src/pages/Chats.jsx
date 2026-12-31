import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import Page from '../components/Page.jsx';
import Avatar from '../components/Avatar.jsx';
import Icon, { PlatformIcon } from '../components/Icon.jsx';
import SquadLobbyChat from '../components/SquadLobbyChat.jsx';
import ChatMessageContent from '../components/ChatMessageContent.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useMediaViewer } from '../context/MediaViewerContext.jsx';
import { chatsApi, squadsApi } from '../services/endpoints.js';
import { timeAgo, mediaUrl } from '../utils/format.js';

function safeVoiceUrl(raw) {
  const s = String(raw || '').trim();
  if (!/^https?:\/\//i.test(s)) return null;
  return s;
}

export default function Chats() {
  const { id: paramConvId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { socket, refreshCounts, setUnreadChats, seedPresence } = useSocket();
  const toast = useToast();
  const { openMedia } = useMediaViewer();

  const [tab, setTab] = useState('dm'); // 'dm' | 'squads'
  const [filterQ, setFilterQ] = useState('');
  const [userSearchResults, setUserSearchResults] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [conversations, setConversations] = useState([]);
  const [friends, setFriends] = useState([]);
  const [squads, setSquads] = useState([]);
  const [showNewDm, setShowNewDm] = useState(false);

  const [activeConvId, setActiveConvId] = useState(paramConvId || null);
  const [activeSquadId, setActiveSquadId] = useState(searchParams.get('squad') || null);

  const [messages, setMessages] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [canReply, setCanReply] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [attachFiles, setAttachFiles] = useState([]);
  const [uploadPct, setUploadPct] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const typingTimerRef = useRef(null);
  const chatInputRef = useRef(null);
  const attachInputRef = useRef(null);
  const endRef = useRef(null);

  const loadInbox = useCallback(async () => {
    try {
      const res = await chatsApi.list();
      const convList = res.conversations || [];
      const friendList = res.friends || [];
      setConversations(convList);
      setFriends(friendList);
      setSquads(res.squads || []);
      if (typeof res.unreadTotal === 'number') setUnreadChats(res.unreadTotal);
      const peersAndFriends = [
        ...convList.map((c) => c.peer),
        ...friendList,
      ].filter(Boolean);
      if (peersAndFriends.length) seedPresence(peersAndFriends);
    } catch (err) {
      toast.error(err.message || 'Could not load chats');
    } finally {
      setLoadingList(false);
    }
  }, [toast, setUnreadChats, seedPresence]);

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  // Handle ?user=<id> shortcut from Profile "Chat" button or ?squad=<id> from Squad Up.
  const targetUserParam = searchParams.get('user');
  const targetSquadParam = searchParams.get('squad');

  useEffect(() => {
    if (targetSquadParam) {
      setTab('squads');
      setActiveSquadId(targetSquadParam);
      setActiveConvId(null);
      return;
    }
    if (!targetUserParam) return;
    let alive = true;
    chatsApi
      .openWith(targetUserParam)
      .then((res) => {
        if (!alive) return;
        const conv = res.conversation;
        if (!conv) return;
        setTab('dm');
        setActiveSquadId(null);
        setConversations((prev) => {
          const rest = prev.filter((c) => String(c._id) !== String(conv._id));
          return [conv, ...rest];
        });
        setActiveConvId(conv._id);
        setCanReply(true);
        navigate(`/chats/${conv._id}`, { replace: true });
        loadInbox();
      })
      .catch((err) => {
        if (!alive) return;
        toast.error(err.message || 'Could not start conversation');
        setSearchParams({}, { replace: true });
      });
    return () => {
      alive = false;
    };
  }, [targetUserParam, targetSquadParam, navigate, setSearchParams, loadInbox, toast]);

  useEffect(() => {
    if (paramConvId) {
      setTab('dm');
      setActiveSquadId(null);
      setActiveConvId(paramConvId);
    }
  }, [paramConvId]);

  // Auto-select first conversation on desktop only when no deep-link target is pending.
  useEffect(() => {
    if (targetUserParam || targetSquadParam) return;
    if (tab === 'dm' && !activeConvId && conversations.length > 0 && window.innerWidth > 760) {
      setActiveConvId(conversations[0]._id);
    }
    if (tab === 'squads' && !activeSquadId && squads.length > 0 && window.innerWidth > 760) {
      setActiveSquadId(squads[0]._id);
    }
  }, [tab, activeConvId, activeSquadId, conversations, squads, targetUserParam, targetSquadParam]);

  // Load messages for selected DM conversation and focus chatbox.
  useEffect(() => {
    if (tab !== 'dm' || !activeConvId) {
      setMessages([]);
      return;
    }
    let alive = true;
    setLoadingMsgs(true);
    setPeerTyping(false);
    setReplyTo(null);
    setAttachFiles([]);
    setUploadPct(0);
    chatsApi
      .messages(activeConvId, { limit: 60 })
      .then((res) => {
        if (!alive) return;
        setMessages(res.items || []);
        setCanReply(true);
        setConversations((prev) =>
          prev.map((c) => (String(c._id) === String(activeConvId) ? { ...c, unreadCount: 0 } : c))
        );
        refreshCounts();
        setTimeout(() => chatInputRef.current?.focus(), 60);
      })
      .catch((err) => {
        if (alive) toast.error(err.message || 'Could not load messages');
      })
      .finally(() => {
        if (alive) setLoadingMsgs(false);
      });
    return () => {
      alive = false;
    };
  }, [tab, activeConvId, refreshCounts, toast]);

  // Subscribe to Socket.IO DM events.
  useEffect(() => {
    if (!socket) return undefined;

    if (tab === 'dm' && activeConvId) {
      socket.emit('dm:join_room', activeConvId);
    }

    const onDmMessage = (payload) => {
      if (!payload?.message) return;
      if (String(payload.conversationId) === String(activeConvId)) {
        setMessages((prev) =>
          prev.some((m) => String(m._id) === String(payload.message._id))
            ? prev
            : [...prev, payload.message]
        );
        setPeerTyping(false);
        chatsApi.markRead(activeConvId).then(refreshCounts).catch(() => {});
      }
      loadInbox();
    };

    const onDmNotify = () => {
      loadInbox();
    };

    const onTyping = (payload) => {
      if (
        String(payload?.conversationId) === String(activeConvId) &&
        String(payload?.userId) !== String(user?._id)
      ) {
        setPeerTyping(Boolean(payload.isTyping));
      }
    };

    const onDmReaction = (payload) => {
      if (String(payload?.conversationId) !== String(activeConvId)) return;
      if (!payload?.messageId) return;
      setMessages((prev) =>
        prev.map((m) =>
          String(m._id) === String(payload.messageId)
            ? { ...m, reactions: payload.reactions || [] }
            : m
        )
      );
    };

    socket.on('dm:message', onDmMessage);
    socket.on('dm:notify', onDmNotify);
    socket.on('dm:typing', onTyping);
    socket.on('dm:reaction', onDmReaction);

    return () => {
      if (activeConvId) socket.emit('dm:leave_room', activeConvId);
      socket.off('dm:message', onDmMessage);
      socket.off('dm:notify', onDmNotify);
      socket.off('dm:typing', onTyping);
      socket.off('dm:reaction', onDmReaction);
    };
  }, [socket, tab, activeConvId, user?._id, loadInbox, refreshCounts]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, peerTyping]);

  const activeConv = conversations.find((c) => String(c._id) === String(activeConvId)) || null;
  const activeSquad = squads.find((s) => String(s._id) === String(activeSquadId)) || null;

  const startFriendChat = async (friendId) => {
    try {
      const res = await chatsApi.openWith(friendId);
      const conv = res.conversation;
      setShowNewDm(false);
      setFilterQ('');
      setUserSearchResults([]);
      setTab('dm');
      setActiveSquadId(null);
      if (conv) {
        setConversations((prev) => {
          const rest = prev.filter((c) => String(c._id) !== String(conv._id));
          return [conv, ...rest];
        });
        setActiveConvId(conv._id);
        setCanReply(true);
        navigate(`/chats/${conv._id}`, { replace: true });
        setTimeout(() => chatInputRef.current?.focus(), 60);
      }
      await loadInbox();
    } catch (err) {
      toast.error(err.message || 'Could not start chat');
    }
  };

  // Debounced cancellable prefix search across all platform users in Direct Chats.
  useEffect(() => {
    const trimmed = filterQ.trim();
    if (tab !== 'dm' || !trimmed) {
      setUserSearchResults([]);
      setSearchingUsers(false);
      return undefined;
    }

    const controller = new AbortController();
    setSearchingUsers(true);
    const timer = setTimeout(async () => {
      try {
        const res = await chatsApi.searchUsers(trimmed, { limit: 12 }, controller.signal);
        if (!controller.signal.aborted) {
          setUserSearchResults(res.items || []);
        }
      } catch (err) {
        if (
          !controller.signal.aborted &&
          err?.name !== 'CanceledError' &&
          err?.code !== 'ERR_CANCELED'
        ) {
          setUserSearchResults([]);
        }
      } finally {
        if (!controller.signal.aborted) setSearchingUsers(false);
      }
    }, 160);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [tab, filterQ]);

  const handleDraftChange = (val) => {
    setDraft(val);
    if (socket && activeConvId) {
      socket.emit('dm:typing', { conversationId: activeConvId, isTyping: Boolean(val.trim()) });
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        socket.emit('dm:typing', { conversationId: activeConvId, isTyping: false });
      }, 1500);
    }
  };

  const addAttachFiles = (incoming) => {
    const valid = Array.from(incoming || []).filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/')
    );
    if (!valid.length) return;
    setAttachFiles((prev) => [...prev, ...valid].slice(0, 2));
  };

  const reactDm = async (messageId, emoji) => {
    if (!activeConvId) return;
    try {
      const res = await chatsApi.reactMessage(activeConvId, messageId, emoji);
      if (res?.reactions) {
        setMessages((prev) =>
          prev.map((m) => (String(m._id) === String(messageId) ? { ...m, reactions: res.reactions } : m))
        );
      }
    } catch (err) {
      toast.error(err.message || 'Could not update reaction');
    }
  };

  const openAttachment = (msg, idx) => {
    const media = msg?.attachments || [];
    if (!media.length) return;
    openMedia({
      post: {
        _id: msg._id,
        kind: media[idx]?.type === 'video' ? 'clip' : 'post',
        media,
        author: msg.sender,
        content: msg.content,
      },
      index: idx,
      noSaveShare: true,
    });
  };

  const sendDm = async (e) => {
    e.preventDefault();
    const content = draft.trim();
    if ((!content && attachFiles.length === 0) || !activeConvId || sending) return;
    setSending(true);
    setUploadPct(0);
    try {
      let res;
      if (attachFiles.length > 0) {
        const fd = new FormData();
        if (content) fd.append('content', content);
        if (replyTo?._id) fd.append('replyToId', replyTo._id);
        attachFiles.forEach((f) => fd.append('media', f));
        res = await chatsApi.send(activeConvId, fd, (evt) => {
          if (evt.total) setUploadPct(Math.round((evt.loaded / evt.total) * 100));
        });
      } else {
        res = await chatsApi.send(activeConvId, {
          content,
          replyToId: replyTo?._id || undefined,
        });
      }
      setDraft('');
      setReplyTo(null);
      setAttachFiles([]);
      setUploadPct(0);
      if (socket) socket.emit('dm:typing', { conversationId: activeConvId, isTyping: false });
      if (res?.message) {
        setMessages((prev) =>
          prev.some((m) => String(m._id) === String(res.message._id))
            ? prev
            : [...prev, res.message]
        );
      }
      loadInbox();
    } catch (err) {
      toast.error(err.message || 'Could not send message');
    } finally {
      setSending(false);
    }
  };

  const toggleActiveSquadReady = async () => {
    if (!activeSquad) return;
    try {
      const res = await squadsApi.toggleReady(activeSquad._id);
      if (res?.squad) {
        setSquads((prev) => prev.map((s) => (String(s._id) === String(res.squad._id) ? res.squad : s)));
      }
    } catch (err) {
      toast.error(err.message || 'Could not update ready status');
    }
  };

  const q = filterQ.trim().toLowerCase();
  const filteredConvs = conversations.filter((c) => {
    if (!q) return true;
    const name = `${c.peer?.displayName || ''} ${c.peer?.username || ''}`.toLowerCase();
    return name.includes(q);
  });
  const convPeerIds = new Set(filteredConvs.map((c) => String(c.peer?._id || '')));
  const friendIdsSet = new Set(friends.map((f) => String(f._id)));
  const discoveryUsers = q
    ? userSearchResults.filter((u) => !convPeerIds.has(String(u._id)))
    : [];
  const filteredSquads = squads.filter((s) => {
    if (!q) return true;
    const text = `${s.game?.title || ''} ${s.description || ''}`.toLowerCase();
    return text.includes(q);
  });

  return (
    <Page title="Chats" noRail>
      <div className="card chat-layout">
        {/* Left pane: threads & active squads */}
        <aside
          style={{
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
          }}
        >
          <div style={{ padding: 14, borderBottom: '1px solid var(--border)' }}>
            <div className="row gap-6 mb-10">
              <button
                type="button"
                className={`chip grow ${tab === 'dm' ? 'chip-accent' : ''}`}
                style={{ justifyContent: 'center' }}
                onClick={() => setTab('dm')}
              >
                <Icon name="chat" size={14} /> Direct ({conversations.length})
              </button>
              <button
                type="button"
                className={`chip grow ${tab === 'squads' ? 'chip-accent' : ''}`}
                style={{ justifyContent: 'center' }}
                onClick={() => setTab('squads')}
              >
                <Icon name="squad" size={14} /> Squads ({squads.length})
              </button>
            </div>

            <div className="row gap-6">
              <div style={{ position: 'relative', flex: 1 }}>
                <input
                  className="input grow"
                  style={{ width: '100%', padding: '7px 28px 7px 10px', fontSize: 13 }}
                  placeholder={tab === 'dm' ? 'Search gamers or chats…' : 'Search joined squads…'}
                  value={filterQ}
                  onChange={(e) => setFilterQ(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && filterQ) setFilterQ('');
                  }}
                />
                {filterQ && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setFilterQ('')}
                    style={{
                      position: 'absolute',
                      right: 6,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 0,
                      color: 'var(--text-dim)',
                      cursor: 'pointer',
                      fontSize: 14,
                      lineHeight: 1,
                      padding: 4,
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
              {tab === 'dm' && (
                <button
                  type="button"
                  className={`btn btn-sm ${showNewDm ? 'btn-accent' : 'btn-outline'}`}
                  title="New direct message"
                  onClick={() => setShowNewDm((v) => !v)}
                >
                  <Icon name="plus" size={14} />
                </button>
              )}
            </div>

            {tab === 'dm' && showNewDm && (
              <div className="squad-roster mt-10 fade-in" style={{ maxHeight: 190, overflowY: 'auto' }}>
                <div className="text-xs dim mb-6">Mutual friends:</div>
                {friends.length === 0 ? (
                  <div className="text-xs dim">
                    Visit any gamer profile and click Chat, or follow each other to appear here.
                  </div>
                ) : (
                  <div className="col gap-6">
                    {friends.map((f) => (
                      <button
                        key={f._id}
                        type="button"
                        className="btn btn-ghost btn-sm btn-block"
                        style={{ justifyContent: 'flex-start', gap: 8 }}
                        onClick={() => startFriendChat(f._id)}
                      >
                        <Avatar user={f} size={24} link={false} />
                        <span className="truncate">{f.displayName || f.username}</span>
                        <span className="text-xs dim">@{f.username}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={{ flex: 1, overflowY: 'auto' }}>
            {loadingList && <div className="text-sm dim center" style={{ padding: 24 }}>Loading…</div>}

            {!loadingList && tab === 'dm' && (
              <>
                {q && (
                  <>
                    {(searchingUsers || discoveryUsers.length > 0) && (
                      <div
                        className="text-xs dim spread"
                        style={{ padding: '8px 12px 4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em' }}
                      >
                        <span>People on GameRIN</span>
                        {searchingUsers && <span>Searching…</span>}
                      </div>
                    )}
                    {!searchingUsers && discoveryUsers.length === 0 && filteredConvs.length === 0 ? (
                      <div className="text-sm dim center" style={{ padding: 20 }}>
                        No gamers found matching &ldquo;{filterQ.trim()}&rdquo;.
                      </div>
                    ) : (
                      discoveryUsers.map((u) => {
                        const isFriend = friendIdsSet.has(String(u._id));
                        return (
                          <button
                            key={`find-${u._id}`}
                            type="button"
                            className="notif"
                            style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                            onClick={() => startFriendChat(u._id)}
                          >
                            <Avatar user={u} size={36} link={false} />
                            <div className="grow" style={{ minWidth: 0 }}>
                              <div className="spread gap-6">
                                <span className="nowrap" style={{ fontWeight: 600, fontSize: 14 }}>
                                  {u.displayName || u.username}
                                </span>
                                {isFriend ? (
                                  <span className="chip" style={{ padding: '1px 7px', fontSize: 11 }}>
                                    Friend
                                  </span>
                                ) : (
                                  <span className="text-xs dim">Chat</span>
                                )}
                              </div>
                              <div className="spread gap-6 mt-4">
                                <span className="text-xs dim nowrap">
                                  @{u.username}{u.level ? ` · Lv ${u.level}` : ''}
                                </span>
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                    {filteredConvs.length > 0 && (
                      <div
                        className="text-xs dim"
                        style={{ padding: '10px 12px 4px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em' }}
                      >
                        Recent Chats
                      </div>
                    )}
                  </>
                )}

                {!q && filteredConvs.length === 0 ? (
                  <div className="text-sm dim center" style={{ padding: 24 }}>
                    Type a name or username above to message anyone, or tap + for friends.
                  </div>
                ) : (
                  filteredConvs.map((c) => {
                  const selected = String(c._id) === String(activeConvId);
                  return (
                    <button
                      key={c._id}
                      type="button"
                      className={`notif ${selected ? 'unread' : ''}`}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        cursor: 'pointer',
                        background: selected ? 'var(--accent-soft)' : undefined,
                      }}
                      onClick={() => {
                        setActiveConvId(c._id);
                        navigate(`/chats/${c._id}`, { replace: true });
                      }}
                    >
                      <Avatar user={c.peer} size={38} link={false} />
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="spread gap-6">
                          <span className="nowrap" style={{ fontWeight: 600, fontSize: 14 }}>
                            {c.peer?.displayName || c.peer?.username}
                          </span>
                          <span className="text-xs dim">{timeAgo(c.lastMessageAt)}</span>
                        </div>
                        <div className="spread gap-6 mt-4">
                          <span className="text-xs dim nowrap">
                            {c.lastMessageText || `@${c.peer?.username}`}
                          </span>
                          {c.unreadCount > 0 && (
                            <span className="nav-badge" style={{ marginLeft: 0 }}>
                              {c.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
                )}
              </>
            )}

            {!loadingList && tab === 'squads' && (
              filteredSquads.length === 0 ? (
                <div className="text-sm dim center" style={{ padding: 24 }}>
                  Join or create a lobby on <Link to="/squads" className="tag">Squad Up</Link> to chat with your team.
                </div>
              ) : (
                filteredSquads.map((s) => {
                  const selected = String(s._id) === String(activeSquadId);
                  return (
                    <button
                      key={s._id}
                      type="button"
                      className={`notif ${selected ? 'unread' : ''}`}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        cursor: 'pointer',
                        background: selected ? 'var(--accent-soft)' : undefined,
                      }}
                      onClick={() => setActiveSquadId(s._id)}
                    >
                      <div className="notif-icon"><Icon name="gamepad" size={18} /></div>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="spread gap-6">
                          <span className="nowrap" style={{ fontWeight: 600, fontSize: 14 }}>
                            {s.game?.shortName || s.game?.title || 'Squad'}
                          </span>
                          <span className="text-xs dim">
                            {(s.currentPlayers || []).length}/{s.maxPlayers}
                          </span>
                        </div>
                        <div className="text-xs dim nowrap mt-4">{s.description}</div>
                      </div>
                    </button>
                  );
                })
              )
            )}
          </div>
        </aside>

        {/* Right pane: active DM conversation OR active Squad lobby chat */}
        <section style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {tab === 'dm' && activeConv ? (
            <>
              <header
                className="spread wrap gap-10"
                style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)' }}
              >
                <div className="row gap-10">
                  <Avatar user={activeConv.peer} size={38} />
                  <div>
                    <div className="row gap-8">
                      <Link to={`/u/${activeConv.peer?.username}`} style={{ fontWeight: 700, fontSize: 15 }}>
                        {activeConv.peer?.displayName || activeConv.peer?.username}
                      </Link>
                      {activeConv.isFriend && (
                        <span className="chip chip-accent" style={{ fontSize: 11, padding: '2px 8px' }}>
                          Friend
                        </span>
                      )}
                    </div>
                    <div className="text-xs dim">
                      @{activeConv.peer?.username} · {activeConv.peer?.gamerId}
                    </div>
                  </div>
                </div>

                <Link to={`/u/${activeConv.peer?.username}`} className="btn btn-outline btn-sm">
                  View profile
                </Link>
              </header>

              <div
                className={dragOver ? 'chat-drop-active' : ''}
                onDragOver={(e) => {
                  if (!canReply) return;
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  if (!canReply) return;
                  e.preventDefault();
                  setDragOver(false);
                  addAttachFiles(e.dataTransfer?.files);
                }}
                style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
              >
                <div
                  style={{
                    flex: 1,
                    padding: 18,
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    maxHeight: '56vh',
                  }}
                >
                  {loadingMsgs && <div className="text-sm dim center" style={{ padding: 24 }}>Loading messages…</div>}
                  {!loadingMsgs && !messages.length && (
                    <div className="text-sm dim center" style={{ padding: 36 }}>
                      Say hi to {activeConv.peer?.displayName || activeConv.peer?.username} or drag &amp; drop a clip or screenshot!
                    </div>
                  )}

                  {messages.map((m) => {
                    const mine = String(m.sender?._id || m.sender) === String(user?._id);
                    const shared = m.sharedPost;
                    return (
                      <div
                        key={m._id}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: mine ? 'flex-end' : 'flex-start',
                        }}
                      >
                        <div
                          style={{
                            maxWidth: '75%',
                            padding: '10px 14px',
                            borderRadius: 14,
                            background: mine ? 'var(--accent-soft)' : 'var(--surface-2)',
                            border: mine ? '1px solid var(--accent-line)' : '1px solid var(--glass-border)',
                          }}
                        >
                          <ChatMessageContent
                            message={m}
                            myUserId={user?._id}
                            onReply={
                              canReply
                                ? (msg) => {
                                    setReplyTo(msg);
                                    chatInputRef.current?.focus();
                                  }
                                : undefined
                            }
                            onReact={reactDm}
                            onOpenAttachment={openAttachment}
                          />
                          {shared && (
                            <div
                              className="card card-pad mt-8"
                              style={{ background: 'var(--bg-2)' }}
                            >
                              <div className="spread gap-6 mb-4">
                                <span className="text-xs dim">
                                  {shared.kind === 'clip' ? 'Shared Clip' : 'Shared Post'} by @{shared.author?.username}
                                </span>
                                <Link to={`/post/${shared._id}`} className="text-xs tag">
                                  Open
                                </Link>
                              </div>
                              {shared.content && (
                                <div className="text-sm nowrap">
                                  {shared.content}
                                </div>
                              )}
                              {shared.media?.[0]?.type === 'video' && (
                                <button
                                  type="button"
                                  onClick={() => openMedia({ post: shared, index: 0 })}
                                  className="inline-media-wrap single mt-8"
                                  style={{ width: '100%', maxHeight: 200, minHeight: 130, borderRadius: 10 }}
                                >
                                  <video
                                    src={mediaUrl(shared.media[0].url)}
                                    preload="metadata"
                                    muted
                                    poster={shared.media[0].thumbnail ? mediaUrl(shared.media[0].thumbnail) : undefined}
                                    style={{ maxHeight: 200 }}
                                  />
                                  <span className="inline-center-play" aria-hidden="true">
                                    <Icon name="play" size={20} />
                                  </span>
                                </button>
                              )}
                              {shared.media?.[0]?.type === 'image' && (
                                <button
                                  type="button"
                                  className="inline-img-btn mt-8"
                                  style={{ borderRadius: 8, overflow: 'hidden' }}
                                  onClick={() => openMedia({ post: shared, index: 0 })}
                                >
                                  <img
                                    src={mediaUrl(shared.media[0].url)}
                                    alt=""
                                    style={{ width: '100%', maxHeight: 150, objectFit: 'cover', borderRadius: 8 }}
                                  />
                                </button>
                              )}
                            </div>
                          )}
                          <div className="text-xs dim mt-4" style={{ fontSize: 11 }}>
                            {timeAgo(m.createdAt)}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {peerTyping && (
                    <div className="text-xs dim fade-in">
                      {activeConv.peer?.displayName || activeConv.peer?.username} is typing…
                    </div>
                  )}
                  <div ref={endRef} />
                </div>

                <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)' }}>
                  {canReply ? (
                    <div className="col gap-8">
                      {replyTo && (
                        <div className="chat-reply-banner spread gap-8">
                          <div style={{ minWidth: 0 }}>
                            <div className="text-xs" style={{ fontWeight: 700 }}>
                              Replying to @{replyTo.sender?.username || 'gamer'}
                            </div>
                            <div className="text-xs dim nowrap">
                              {replyTo.content || (replyTo.attachments?.length ? 'Media attachment' : 'Shared post')}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="icon-btn sm"
                            onClick={() => setReplyTo(null)}
                            aria-label="Cancel reply"
                          >
                            <Icon name="close" size={13} />
                          </button>
                        </div>
                      )}

                      {attachFiles.length > 0 && (
                        <div className="row gap-8 wrap">
                          {attachFiles.map((f, idx) => (
                            <div key={`${f.name}-${idx}`} className="chat-attach-preview">
                              <span className="text-xs nowrap" style={{ maxWidth: 160 }}>
                                {f.type.startsWith('video/') ? 'Clip: ' : 'Img: '}
                                {f.name}
                              </span>
                              <button
                                type="button"
                                className="chat-attach-rm"
                                onClick={() => setAttachFiles((prev) => prev.filter((_, i) => i !== idx))}
                                aria-label="Remove attachment"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {sending && attachFiles.length > 0 && uploadPct > 0 && (
                        <div className="row gap-8">
                          <div className="progress-track grow" style={{ height: 5 }}>
                            <div className="progress-fill" style={{ width: `${uploadPct}%` }} />
                          </div>
                          <span className="text-xs muted">{uploadPct}%</span>
                        </div>
                      )}

                      <form className="row gap-8" onSubmit={sendDm}>
                        <input
                          ref={attachInputRef}
                          type="file"
                          multiple
                          accept="image/*,video/mp4,video/webm,video/quicktime"
                          hidden
                          onChange={(e) => {
                            addAttachFiles(e.target.files);
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => attachInputRef.current?.click()}
                          title="Attach image or clip (up to 2)"
                          disabled={sending || attachFiles.length >= 2}
                        >
                          <Icon name="image" size={15} />
                        </button>
                        <input
                          ref={chatInputRef}
                          className="input grow"
                          maxLength={2000}
                          placeholder={`Message @${activeConv.peer?.username}…`}
                          value={draft}
                          onChange={(e) => handleDraftChange(e.target.value)}
                        />
                        <button
                          type="submit"
                          className="btn btn-primary"
                          disabled={sending || (!draft.trim() && attachFiles.length === 0)}
                        >
                          <Icon name="send" size={15} /> {sending ? `${uploadPct || 100}%` : 'Send'}
                        </button>
                      </form>
                    </div>
                  ) : (
                    <div className="text-xs dim center">
                      Follow each other (mutual friends) to send new messages in this chat.
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : tab === 'squads' && activeSquad ? (
            <div style={{ padding: 18, display: 'flex', flexDirection: 'column', flex: 1 }}>
              <div className="spread wrap gap-10 mb-12" style={{ paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
                <div>
                  <div className="row gap-8 wrap">
                    <span className="chip chip-accent">
                      <Icon name="gamepad" size={13} /> {activeSquad.game?.shortName || activeSquad.game?.title}
                    </span>
                    <span className="chip"><PlatformIcon platform={activeSquad.platform} size={13} /> {activeSquad.platform}</span>
                    <span className="chip">
                      {(activeSquad.currentPlayers || []).length}/{activeSquad.maxPlayers} players
                    </span>
                  </div>
                  <p className="text-sm mt-8" style={{ marginBottom: 0 }}>{activeSquad.description}</p>
                </div>

                <div className="row gap-8 wrap">
                  <button
                    type="button"
                    className={`btn btn-sm ${(activeSquad.readyPlayers || []).includes(String(user?._id)) ? 'btn-accent' : 'btn-outline'}`}
                    onClick={toggleActiveSquadReady}
                  >
                    <Icon name="check" size={14} />{' '}
                    {(activeSquad.readyPlayers || []).includes(String(user?._id)) ? 'Ready ✓' : 'Ready Up'}
                  </button>
                  <Link to="/squads" className="btn btn-ghost btn-sm">Open Squad Up →</Link>
                </div>
              </div>

              {(activeSquad.partyCode || safeVoiceUrl(activeSquad.voiceLink)) && (
                <div className="row gap-10 wrap mb-12">
                  {activeSquad.partyCode && (
                    <button
                      type="button"
                      className="chip chip-accent"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeSquad.partyCode);
                        toast.success('Party code copied');
                      }}
                    >
                      <Icon name="copy" size={13} /> Code: <b>{activeSquad.partyCode}</b>
                    </button>
                  )}
                  {safeVoiceUrl(activeSquad.voiceLink) && (
                    <a
                      href={safeVoiceUrl(activeSquad.voiceLink)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="chip chip-accent"
                    >
                      <Icon name="link" size={13} /> Join Voice / Discord
                    </a>
                  )}
                </div>
              )}

              <SquadLobbyChat
                squadId={activeSquad._id}
                isClosed={activeSquad.status === 'closed'}
                onSquadChange={(updated) => {
                  if (updated.status === 'closed') {
                    setSquads((prev) => prev.filter((s) => String(s._id) !== String(updated._id)));
                    setActiveSquadId(null);
                  } else {
                    setSquads((prev) =>
                      prev.map((s) => (String(s._id) === String(updated._id) ? { ...s, ...updated } : s))
                    );
                  }
                }}
                maxHeight={360}
              />
            </div>
          ) : (
            <div className="center" style={{ flex: 1, padding: 36, flexDirection: 'column', gap: 10 }}>
              <div className="empty-icon-wrap"><Icon name="chat" size={26} /></div>
              <h3 style={{ margin: 0 }}>Select a conversation</h3>
              <p className="muted text-sm center" style={{ maxWidth: 340 }}>
                Chat 1-on-1 with mutual friends or hop into live chat for any Squad Up lobby you joined.
              </p>
            </div>
          )}
        </section>
      </div>
    </Page>
  );
}
