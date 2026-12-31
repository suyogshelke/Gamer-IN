import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { squadsApi } from '../services/endpoints.js';
import Page from '../components/Page.jsx';
import Spinner from '../components/Spinner.jsx';
import Avatar from '../components/Avatar.jsx';

export default function LfgBoard() {
  const { user } = useAuth();
  const [squads, setSquads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [game, setGame] = useState('');
  const [platform, setPlatform] = useState('PC');
  const [description, setDescription] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [micRequired, setMicRequired] = useState(false);

  const fetchSquads = async () => {
    try {
      setLoading(true);
      const res = await squadsApi.list();
      setSquads(res.data);
    } catch (err) {
      setError('Failed to load squads');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSquads();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!user) return alert('You must be logged in');
    // Ideally we would have a game picker, for simplicity assuming game ID is pasted or hardcoded
    // Since we don't have a game picker in this simple version, let's just alert
    if (!game) return alert('Game ID is required');

    try {
      await squadsApi.create({ game, platform, description, maxPlayers, micRequired });
      setShowForm(false);
      fetchSquads();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create squad');
    }
  };

  const handleJoin = async (id) => {
    try {
      await squadsApi.join(id);
      fetchSquads();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to join squad');
    }
  };

  const handleLeave = async (id) => {
    try {
      await squadsApi.leave(id);
      fetchSquads();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to leave squad');
    }
  };

  if (loading && !squads.length) {
    return (
      <Page title="LFG Matchmaking">
        <div className="center mt-4"><Spinner /></div>
      </Page>
    );
  }

  return (
    <Page title="Looking For Group (LFG)">
      <div className="card p-4 mb-4">
        <div className="row align-items-center">
          <div className="col">
            <h2 className="h4 mb-1">Squad Up</h2>
            <p className="text-secondary mb-0">Find teammates for your favorite games.</p>
          </div>
          <div className="col-auto">
            <button className="btn btn-primary" onClick={() => setShowForm(!showForm)}>
              {showForm ? 'Cancel' : 'Create Squad'}
            </button>
          </div>
        </div>

        {showForm && (
          <form onSubmit={handleCreate} className="mt-4 pt-3 border-top">
            <div className="row g-3">
              <div className="col-md-6">
                <label className="form-label">Game ID</label>
                <input type="text" className="form-control" value={game} onChange={(e) => setGame(e.target.value)} required placeholder="Enter Game ID" />
              </div>
              <div className="col-md-3">
                <label className="form-label">Platform</label>
                <select className="form-select" value={platform} onChange={(e) => setPlatform(e.target.value)}>
                  <option value="PC">PC</option>
                  <option value="PS5">PS5</option>
                  <option value="Xbox">Xbox</option>
                  <option value="Mobile">Mobile</option>
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label">Max Players</label>
                <input type="number" className="form-control" value={maxPlayers} onChange={(e) => setMaxPlayers(e.target.value)} min="2" max="16" />
              </div>
              <div className="col-12">
                <label className="form-label">Description</label>
                <input type="text" className="form-control" value={description} onChange={(e) => setDescription(e.target.value)} required placeholder="e.g. Need a healer for ranked climbing" />
              </div>
              <div className="col-12">
                <div className="form-check">
                  <input type="checkbox" className="form-check-input" id="micReq" checked={micRequired} onChange={(e) => setMicRequired(e.target.checked)} />
                  <label className="form-check-label" htmlFor="micReq">Microphone Required</label>
                </div>
              </div>
              <div className="col-12">
                <button type="submit" className="btn btn-primary">Post LFG</button>
              </div>
            </div>
          </form>
        )}
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="row g-3">
        {squads.map(squad => {
          const inSquad = user && squad.currentPlayers.some(p => p._id === user._id);
          const isFull = squad.status === 'full';

          return (
            <div className="col-md-6" key={squad._id}>
              <div className="card h-100 p-3">
                <div className="d-flex justify-content-between mb-2">
                  <span className="badge bg-secondary">{squad.game?.title || 'Unknown Game'}</span>
                  <span className="badge bg-dark">{squad.platform}</span>
                </div>
                <h5 className="mb-1">{squad.description}</h5>
                <div className="text-secondary small mb-3">
                  Hosted by {squad.creator?.username}
                  {squad.micRequired && <span className="ms-2">🎙️ Mic Req</span>}
                </div>
                
                <div className="mb-3 d-flex align-items-center gap-1">
                  {squad.currentPlayers.map(p => (
                     <Avatar key={p._id} user={p} size={24} />
                  ))}
                  <span className="text-secondary small ms-2">
                    {squad.currentPlayers.length} / {squad.maxPlayers}
                  </span>
                </div>

                <div className="mt-auto">
                  {inSquad ? (
                    <button className="btn btn-outline-danger btn-sm w-100" onClick={() => handleLeave(squad._id)}>Leave Squad</button>
                  ) : (
                    <button 
                      className="btn btn-outline-primary btn-sm w-100" 
                      onClick={() => handleJoin(squad._id)}
                      disabled={isFull}
                    >
                      {isFull ? 'Squad Full' : 'Join Squad'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {squads.length === 0 && !loading && (
          <div className="col-12 text-center text-secondary py-5">
            No open squads right now. Be the first to squad up!
          </div>
        )}
      </div>
    </Page>
  );
}
