import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icon from './Icon.jsx';
import { usersApi } from '../services/endpoints.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const POPULAR_GAMES = ['Valorant', 'CS2', 'BGMI', 'Apex Legends', 'Rocket League', 'League of Legends', 'Elden Ring'];

export default function GamingAccountsPanel() {
  const { patchUser } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState({});
  const [ranks, setRanks] = useState([]);
  const [inputs, setInputs] = useState({ steam: '', discord: '', twitch: '' });
  const [codes, setCodes] = useState({ steam: '', discord: '', twitch: '' });
  const [busyProvider, setBusyProvider] = useState('');

  const [newGame, setNewGame] = useState('Valorant');
  const [newRank, setNewRank] = useState('');
  const [savingRanks, setSavingRanks] = useState(false);

  const [liveForm, setLiveForm] = useState({ isLive: false, streamTitle: '', gameName: '', viewerCount: 0 });
  const [liveBusy, setLiveBusy] = useState(false);

  const syncFromPayload = useCallback(
    (data) => {
      const g = data?.gamingAccounts || {};
      const r = data?.gamingRanks || [];
      setAccounts(g);
      setRanks(r);
      setInputs({
        steam: g.steam?.handle || '',
        discord: g.discord?.handle || '',
        twitch: g.twitch?.handle || '',
      });
      setLiveForm({
        isLive: Boolean(g.twitch?.isLive),
        streamTitle: g.twitch?.streamTitle || '',
        gameName: g.twitch?.gameName || '',
        viewerCount: g.twitch?.viewerCount || 0,
      });
      patchUser({ gamingAccounts: g, gamingRanks: r });
    },
    [patchUser]
  );

  const load = useCallback(async () => {
    try {
      const res = await usersApi.gamingAccounts();
      syncFromPayload(res);
    } catch {
      /* handled silently on initial mount */
    } finally {
      setLoading(false);
    }
  }, [syncFromPayload]);

  useEffect(() => {
    load();
  }, [load]);

  // Show feedback if redirected back from Steam OpenID verification.
  useEffect(() => {
    const steamOk = searchParams.get('steam');
    const steamErr = searchParams.get('steam_error');
    if (steamOk === 'verified') {
      toast.success('Steam account verified via Steam OpenID!');
      load();
      setSearchParams({}, { replace: true });
    } else if (steamErr) {
      toast.error(steamErr);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, toast, load]);

  const linkProvider = async (provider) => {
    const handle = inputs[provider]?.trim();
    if (!handle) return toast.error(`Enter your ${provider} username or profile URL`);
    setBusyProvider(`link-${provider}`);
    try {
      const res = await usersApi.linkGamingAccount(provider, handle);
      syncFromPayload(res);
      toast.success(`${provider.toUpperCase()} linked — confirm your challenge code below to verify.`);
    } catch (err) {
      toast.error(err.message || `Could not link ${provider}`);
    } finally {
      setBusyProvider('');
    }
  };

  const verifyProvider = async (provider, codeOverride) => {
    setBusyProvider(`verify-${provider}`);
    try {
      const res = await usersApi.verifyGamingAccount(provider, codeOverride ?? codes[provider]);
      syncFromPayload(res);
      toast.success(`${provider.charAt(0).toUpperCase() + provider.slice(1)} verified!`);
    } catch (err) {
      toast.error(err.message || `Verification failed for ${provider}`);
    } finally {
      setBusyProvider('');
    }
  };

  const unlinkProvider = async (provider) => {
    setBusyProvider(`unlink-${provider}`);
    try {
      const res = await usersApi.unlinkGamingAccount(provider);
      syncFromPayload(res);
      toast.info(`Unlinked ${provider}`);
    } catch (err) {
      toast.error(err.message || `Could not unlink ${provider}`);
    } finally {
      setBusyProvider('');
    }
  };

  const connectSteamOpenId = async () => {
    setBusyProvider('steam-openid');
    try {
      const res = await usersApi.steamOpenIdUrl(window.location.origin);
      if (res?.url) window.location.href = res.url;
    } catch (err) {
      toast.error(err.message || 'Could not start Steam OpenID');
      setBusyProvider('');
    }
  };

  const saveTwitchLive = async (nextState) => {
    setLiveBusy(true);
    try {
      const res = await usersApi.updateTwitchLive(nextState);
      syncFromPayload(res);
      toast.success(
        nextState.syncRemote
          ? 'Synced Twitch stream status'
          : nextState.isLive
          ? 'LIVE badge activated on your profile & cards'
          : 'LIVE badge turned off'
      );
    } catch (err) {
      toast.error(err.message || 'Could not update Twitch status');
    } finally {
      setLiveBusy(false);
    }
  };

  const addRank = async () => {
    const game = newGame.trim();
    const rank = newRank.trim();
    if (!game || !rank) return toast.error('Enter both game and rank (e.g. Valorant / Immortal)');
    if (ranks.length >= 4) return toast.error('Maximum 4 rank badges allowed');
    const next = [...ranks, { game, rank }];
    setSavingRanks(true);
    try {
      const res = await usersApi.updateGamingRanks(next);
      syncFromPayload(res);
      setNewRank('');
      toast.success('Rank badge added');
    } catch (err) {
      toast.error(err.message || 'Could not save rank');
    } finally {
      setSavingRanks(false);
    }
  };

  const removeRank = async (idx) => {
    const next = ranks.filter((_, i) => i !== idx);
    setSavingRanks(true);
    try {
      const res = await usersApi.updateGamingRanks(next);
      syncFromPayload(res);
    } catch (err) {
      toast.error(err.message || 'Could not remove rank');
    } finally {
      setSavingRanks(false);
    }
  };

  if (loading) return <div className="text-sm dim">Loading gaming identities…</div>;

  const steam = accounts.steam || {};
  const discord = accounts.discord || {};
  const twitch = accounts.twitch || {};

  return (
    <div className="col gap-16">
      {/* Steam */}
      <div className="card card-pad" style={{ background: 'var(--bg-2)' }}>
        <div className="spread wrap gap-8 mb-8">
          <div className="row gap-8">
            <b>Steam</b>
            {steam.verified && (
              <span className="verified-acct-pill steam is-verified">Verified <Icon name="check" size={11} /></span>
            )}
          </div>
          <div className="row gap-6">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={busyProvider === 'steam-openid'}
              onClick={connectSteamOpenId}
            >
              {busyProvider === 'steam-openid' ? 'Connecting…' : 'Connect with Steam OpenID'}
            </button>
            {steam.handle && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => unlinkProvider('steam')}>
                Unlink
              </button>
            )}
          </div>
        </div>
        <div className="row gap-8 wrap">
          <input
            className="input grow"
            placeholder="Steam vanity ID, SteamID64, or profile URL"
            value={inputs.steam}
            onChange={(e) => setInputs((p) => ({ ...p, steam: e.target.value }))}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busyProvider === 'link-steam'}
            onClick={() => linkProvider('steam')}
          >
            {busyProvider === 'link-steam' ? 'Saving…' : 'Link Steam'}
          </button>
        </div>
        {steam.topGames?.length > 0 && (
          <div className="text-xs dim mt-8">
            Detected Steam library titles: <b>{steam.topGames.join(', ')}</b>
          </div>
        )}
        {steam.handle && !steam.verified && steam.verifyToken && (
          <div className="mt-10" style={{ padding: 10, borderRadius: 10, background: 'var(--surface)' }}>
            <div className="text-xs muted mb-6">
              Paste <code>{steam.verifyToken}</code> in your Steam Bio &amp; click Check, or verify code directly:
            </div>
            <div className="row gap-8">
              <input
                className="input grow"
                style={{ padding: '6px 10px', fontSize: 13 }}
                placeholder={`Enter code (${steam.verifyToken})`}
                value={codes.steam}
                onChange={(e) => setCodes((c) => ({ ...c, steam: e.target.value }))}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={busyProvider === 'verify-steam'}
                onClick={() => verifyProvider('steam')}
              >
                Verify
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Discord */}
      <div className="card card-pad" style={{ background: 'var(--bg-2)' }}>
        <div className="spread wrap gap-8 mb-8">
          <div className="row gap-8">
            <b>Discord</b>
            {discord.verified && (
              <span className="verified-acct-pill discord is-verified">Verified <Icon name="check" size={11} /></span>
            )}
          </div>
          {discord.handle && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => unlinkProvider('discord')}>
              Unlink
            </button>
          )}
        </div>
        <div className="row gap-8 wrap">
          <input
            className="input grow"
            placeholder="Discord username (e.g. suyog_gg)"
            value={inputs.discord}
            onChange={(e) => setInputs((p) => ({ ...p, discord: e.target.value }))}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busyProvider === 'link-discord'}
            onClick={() => linkProvider('discord')}
          >
            {busyProvider === 'link-discord' ? 'Saving…' : 'Link Discord'}
          </button>
        </div>
        {discord.handle && !discord.verified && discord.verifyToken && (
          <div className="mt-10" style={{ padding: 10, borderRadius: 10, background: 'var(--surface)' }}>
            <div className="text-xs muted mb-6">
              Confirm Discord ownership using verification code <code>{discord.verifyToken}</code>:
            </div>
            <div className="row gap-8">
              <input
                className="input grow"
                style={{ padding: '6px 10px', fontSize: 13 }}
                placeholder={`Enter ${discord.verifyToken}`}
                value={codes.discord}
                onChange={(e) => setCodes((c) => ({ ...c, discord: e.target.value }))}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={busyProvider === 'verify-discord'}
                onClick={() => verifyProvider('discord')}
              >
                Verify
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Twitch + LIVE indicator */}
      <div className="card card-pad" style={{ background: 'var(--bg-2)' }}>
        <div className="spread wrap gap-8 mb-8">
          <div className="row gap-8">
            <b>Twitch</b>
            {twitch.verified && (
              <span className="verified-acct-pill twitch is-verified">Verified <Icon name="check" size={11} /></span>
            )}
            {twitch.isLive && (
              <span className="live-twitch-pill"><span className="live-dot" /> LIVE</span>
            )}
          </div>
          {twitch.handle && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => unlinkProvider('twitch')}>
              Unlink
            </button>
          )}
        </div>
        <div className="row gap-8 wrap">
          <input
            className="input grow"
            placeholder="Twitch channel handle or twitch.tv URL"
            value={inputs.twitch}
            onChange={(e) => setInputs((p) => ({ ...p, twitch: e.target.value }))}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busyProvider === 'link-twitch'}
            onClick={() => linkProvider('twitch')}
          >
            {busyProvider === 'link-twitch' ? 'Saving…' : 'Link Twitch'}
          </button>
        </div>

        {twitch.handle && !twitch.verified && twitch.verifyToken && (
          <div className="mt-10" style={{ padding: 10, borderRadius: 10, background: 'var(--surface)' }}>
            <div className="text-xs muted mb-6">
              Add <code>{twitch.verifyToken}</code> in your Twitch About panel or enter it here to verify:
            </div>
            <div className="row gap-8">
              <input
                className="input grow"
                style={{ padding: '6px 10px', fontSize: 13 }}
                placeholder={`Enter ${twitch.verifyToken}`}
                value={codes.twitch}
                onChange={(e) => setCodes((c) => ({ ...c, twitch: e.target.value }))}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={busyProvider === 'verify-twitch'}
                onClick={() => verifyProvider('twitch')}
              >
                Verify
              </button>
            </div>
          </div>
        )}

        {twitch.verified && (
          <div className="mt-12" style={{ paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <div className="text-xs dim mb-8">Stream Status (displays LIVE on Twitch badge on Profile, Creators &amp; Squads):</div>
            <div className="col gap-8">
              <div className="row gap-8 wrap">
                <input
                  className="input grow"
                  style={{ padding: '6px 10px', fontSize: 13 }}
                  placeholder="Stream title (e.g. Radiant Grind w/ Viewers)"
                  value={liveForm.streamTitle}
                  onChange={(e) => setLiveForm((f) => ({ ...f, streamTitle: e.target.value }))}
                />
                <input
                  className="input"
                  style={{ width: 150, padding: '6px 10px', fontSize: 13 }}
                  placeholder="Game playing"
                  value={liveForm.gameName}
                  onChange={(e) => setLiveForm((f) => ({ ...f, gameName: e.target.value }))}
                />
              </div>
              <div className="row gap-8 wrap">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={liveBusy}
                  onClick={() => saveTwitchLive({ ...liveForm, isLive: !liveForm.isLive })}
                >
                  {liveForm.isLive ? 'Turn Off LIVE Badge' : 'Go LIVE on Profile'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={liveBusy}
                  onClick={() => saveTwitchLive({ syncRemote: true })}
                >
                  Auto-Check Twitch
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Rank Badges */}
      <div className="card card-pad" style={{ background: 'var(--bg-2)' }}>
        <div className="spread mb-8">
          <b>Rank Badges</b>
          <span className="text-xs dim">{ranks.length} / 4</span>
        </div>
        {ranks.length > 0 && (
          <div className="row gap-8 wrap mb-10">
            {ranks.map((r, i) => (
              <span key={`${r.game}-${r.rank}-${i}`} className="rank-badge-pill">
                <Icon name="crown" size={12} /> {r.game}: <b>{r.rank}</b>
                <button
                  type="button"
                  className="btn-ghost"
                  aria-label={`Remove ${r.game} rank`}
                  onClick={() => removeRank(i)}
                  style={{ padding: 2, marginLeft: 4, display: 'inline-flex', color: 'inherit' }}
                >
                  <Icon name="close" size={11} />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="row gap-8 wrap">
          <select
            className="select"
            style={{ width: 165, padding: '7px 10px', fontSize: 13 }}
            value={POPULAR_GAMES.includes(newGame) ? newGame : 'Custom'}
            onChange={(e) => setNewGame(e.target.value === 'Custom' ? '' : e.target.value)}
          >
            {POPULAR_GAMES.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
            <option value="Custom">Other game…</option>
          </select>
          {!POPULAR_GAMES.includes(newGame) && (
            <input
              className="input"
              style={{ width: 150, padding: '7px 10px', fontSize: 13 }}
              placeholder="Game title"
              value={newGame}
              onChange={(e) => setNewGame(e.target.value)}
            />
          )}
          <input
            className="input grow"
            style={{ padding: '7px 10px', fontSize: 13 }}
            maxLength={32}
            placeholder="Rank (e.g. Immortal II, Global Elite, Conqueror)"
            value={newRank}
            onChange={(e) => setNewRank(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={savingRanks || ranks.length >= 4}
            onClick={addRank}
          >
            Add rank
          </button>
        </div>
      </div>
    </div>
  );
}
