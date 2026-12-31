import { Squad, Game } from '../models/index.js';
import ErrorResponse from '../utils/errorResponse.js';

/**
 * @desc    Get all open LFG squads
 * @route   GET /api/squads
 * @access  Public
 */
export const getSquads = async (req, res, next) => {
  try {
    const { game, platform, status } = req.query;

    const query = {};
    if (game) query.game = game;
    if (platform) query.platform = platform;
    if (status) query.status = status;
    else query.status = 'open'; // Default to open squads

    const squads = await Squad.find(query)
      .populate('creator', 'username avatar displayName isOnline')
      .populate('game', 'title shortName cover')
      .populate('currentPlayers', 'username avatar displayName isOnline')
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({ success: true, data: squads });
  } catch (err) {
    next(err);
  }
};

/**
 * @desc    Create a new LFG squad
 * @route   POST /api/squads
 * @access  Private
 */
export const createSquad = async (req, res, next) => {
  try {
    const { game, platform, description, micRequired, maxPlayers } = req.body;

    const targetGame = await Game.findById(game);
    if (!targetGame) {
      return next(new ErrorResponse(`Game not found with id of ${game}`, 404));
    }

    const squad = await Squad.create({
      creator: req.user._id,
      game,
      platform,
      description,
      micRequired,
      maxPlayers,
      currentPlayers: [req.user._id],
    });

    const populatedSquad = await Squad.findById(squad._id)
      .populate('creator', 'username avatar displayName isOnline')
      .populate('game', 'title shortName cover')
      .populate('currentPlayers', 'username avatar displayName isOnline');

    res.status(201).json({ success: true, data: populatedSquad });
  } catch (err) {
    next(err);
  }
};

/**
 * @desc    Join an existing squad
 * @route   POST /api/squads/:id/join
 * @access  Private
 */
export const joinSquad = async (req, res, next) => {
  try {
    const squad = await Squad.findById(req.params.id);

    if (!squad) {
      return next(new ErrorResponse(`Squad not found with id of ${req.params.id}`, 404));
    }

    if (squad.status !== 'open') {
      return next(new ErrorResponse('This squad is no longer open', 400));
    }

    if (squad.currentPlayers.includes(req.user._id)) {
      return next(new ErrorResponse('You are already in this squad', 400));
    }

    if (squad.currentPlayers.length >= squad.maxPlayers) {
      return next(new ErrorResponse('This squad is full', 400));
    }

    squad.currentPlayers.push(req.user._id);

    if (squad.currentPlayers.length === squad.maxPlayers) {
      squad.status = 'full';
    }

    await squad.save();

    const populatedSquad = await Squad.findById(squad._id)
      .populate('creator', 'username avatar displayName isOnline')
      .populate('game', 'title shortName cover')
      .populate('currentPlayers', 'username avatar displayName isOnline');

    res.json({ success: true, data: populatedSquad });
  } catch (err) {
    next(err);
  }
};

/**
 * @desc    Leave a squad
 * @route   POST /api/squads/:id/leave
 * @access  Private
 */
export const leaveSquad = async (req, res, next) => {
  try {
    const squad = await Squad.findById(req.params.id);

    if (!squad) {
      return next(new ErrorResponse(`Squad not found with id of ${req.params.id}`, 404));
    }

    if (!squad.currentPlayers.includes(req.user._id)) {
      return next(new ErrorResponse('You are not in this squad', 400));
    }

    squad.currentPlayers = squad.currentPlayers.filter(
      (playerId) => playerId.toString() !== req.user._id.toString()
    );

    // If creator leaves, assign new creator or close squad
    if (req.user._id.toString() === squad.creator.toString()) {
      if (squad.currentPlayers.length > 0) {
        squad.creator = squad.currentPlayers[0];
      } else {
        squad.status = 'closed';
      }
    }

    if (squad.status === 'full' && squad.currentPlayers.length < squad.maxPlayers) {
      squad.status = 'open';
    }

    await squad.save();

    res.json({ success: true, data: {} });
  } catch (err) {
    next(err);
  }
};
