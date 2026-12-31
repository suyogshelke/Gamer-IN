import Icon from './Icon.jsx';

function safeHttpsUrl(url) {
  const s = String(url || '').trim();
  return /^https?:\/\//i.test(s) ? s : null;
}

/**
 * Displays verified gaming account links (Steam, Discord, Twitch), a live
 * Twitch stream indicator, Steam top-played preview, and competitive rank badges.
 */
export default function GamingIdentityBadges({ user, compact = false }) {
  if (!user) return null;
  const g = user.gamingAccounts || {};
  const ranks = Array.isArray(user.gamingRanks) ? user.gamingRanks : [];

  const steam = g.steam || {};
  const discord = g.discord || {};
  const twitch = g.twitch || {};

  const hasSteam = Boolean(steam.handle);
  const hasDiscord = Boolean(discord.handle);
  const hasTwitch = Boolean(twitch.handle);
  const isLive = Boolean(hasTwitch && twitch.isLive);

  if (!hasSteam && !hasDiscord && !hasTwitch && ranks.length === 0) return null;

  const twitchHref = safeHttpsUrl(twitch.profileUrl);
  const steamHref = safeHttpsUrl(steam.profileUrl);
  const visibleRanks = compact ? ranks.slice(0, 2) : ranks.slice(0, 4);

  if (compact) {
    return (
      <div className="row gap-6 wrap mt-8">
        {isLive && (
          twitchHref ? (
            <a
              href={twitchHref}
              target="_blank"
              rel="noopener noreferrer"
              className="live-twitch-pill"
              onClick={(e) => e.stopPropagation()}
              title={twitch.streamTitle || 'Streaming live on Twitch'}
            >
              <span className="live-dot" /> LIVE on Twitch
            </a>
          ) : (
            <span className="live-twitch-pill">
              <span className="live-dot" /> LIVE on Twitch
            </span>
          )
        )}
        {hasSteam && steam.verified && (
          <span className="verified-acct-pill steam" title={steam.topGames?.length ? `Plays: ${steam.topGames.join(', ')}` : 'Verified Steam'}>
            Steam <Icon name="check" size={11} />
          </span>
        )}
        {hasDiscord && discord.verified && (
          <span className="verified-acct-pill discord" title={`Discord: @${discord.handle}`}>
            Discord <Icon name="check" size={11} />
          </span>
        )}
        {hasTwitch && twitch.verified && !isLive && (
          <span className="verified-acct-pill twitch" title={`Twitch: ${twitch.handle}`}>
            Twitch <Icon name="check" size={11} />
          </span>
        )}
        {visibleRanks.map((r, i) => (
          <span key={`${r.game}-${r.rank}-${i}`} className="rank-badge-pill">
            {r.game} · <b>{r.rank}</b>
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="col gap-10 mt-16">
      {isLive && (
        <div className="live-banner-card">
          <div className="spread wrap gap-10">
            <div className="row gap-10">
              <span className="live-twitch-pill">
                <span className="live-dot" /> LIVE ON TWITCH
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>
                  {twitch.streamTitle || `@${twitch.handle} is streaming live`}
                </div>
                <div className="text-xs dim">
                  {twitch.gameName ? `Playing ${twitch.gameName}` : `twitch.tv/${twitch.handle}`}
                  {twitch.viewerCount > 0 ? ` · ${twitch.viewerCount.toLocaleString()} watching` : ''}
                </div>
              </div>
            </div>
            {twitchHref && (
              <a
                href={twitchHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm"
              >
                Watch Stream
              </a>
            )}
          </div>
        </div>
      )}

      {(hasSteam || hasDiscord || hasTwitch) && (
        <div className="row gap-8 wrap">
          {hasSteam && (
            steamHref ? (
              <a
                href={steamHref}
                target="_blank"
                rel="noopener noreferrer"
                className={`verified-acct-pill steam ${steam.verified ? 'is-verified' : ''}`}
                title={steam.topGames?.length ? `Top games: ${steam.topGames.join(', ')}` : 'Steam Profile'}
              >
                <span>Steam: <b>{steam.handle}</b></span>
                {steam.verified && <Icon name="check" size={12} />}
                {steam.topGames?.length > 0 && (
                  <span className="text-xs dim" style={{ marginLeft: 4 }}>
                    ({steam.topGames.slice(0, 2).join(', ')})
                  </span>
                )}
              </a>
            ) : (
              <span className={`verified-acct-pill steam ${steam.verified ? 'is-verified' : ''}`}>
                Steam: <b>{steam.handle}</b>
                {steam.verified && <Icon name="check" size={12} />}
              </span>
            )
          )}

          {hasDiscord && (
            <span className={`verified-acct-pill discord ${discord.verified ? 'is-verified' : ''}`}>
              <span>Discord: <b>@{discord.handle}</b></span>
              {discord.verified && <Icon name="check" size={12} />}
            </span>
          )}

          {hasTwitch && (
            twitchHref ? (
              <a
                href={twitchHref}
                target="_blank"
                rel="noopener noreferrer"
                className={`verified-acct-pill twitch ${twitch.verified ? 'is-verified' : ''}`}
              >
                <span>Twitch: <b>{twitch.handle}</b></span>
                {twitch.verified && <Icon name="check" size={12} />}
              </a>
            ) : (
              <span className={`verified-acct-pill twitch ${twitch.verified ? 'is-verified' : ''}`}>
                Twitch: <b>{twitch.handle}</b>
                {twitch.verified && <Icon name="check" size={12} />}
              </span>
            )
          )}
        </div>
      )}

      {visibleRanks.length > 0 && (
        <div className="row gap-8 wrap">
          {visibleRanks.map((r, i) => (
            <span key={`${r.game}-${r.rank}-${i}`} className="rank-badge-pill">
              <Icon name="crown" size={12} /> {r.game}: <b>{r.rank}</b>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
