'use strict';
/* MESKC CONNECT moderation. Student moderators: public content and channels.
   Staff (the placement cell, officers with manage_community): also members,
   warnings, suspensions, figures and the log. Admin only: choosing moderators. */
const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { as, refusals, id, noStore } = require('../utils/community/http');
const C = require('../utils/community/core');
const M = require('../utils/community/moderation');
const D = require('../utils/community/discover');

const router = express.Router();
router.use(requireAuth, noStore, as(C.requireModerator));
const staff = (req, _res, next) => { C.requireStaff(req.user); next(); };
const TYPES = ['post', 'comment', 'project'];
const type = (req) => C.oneOf(req.params.type, TYPES, 'That cannot be moderated.');

router.get('/reports', (req, res) => res.json(M.reports(req.a, req.query)));
router.post('/reports/dismiss', (req, res) => { M.dismiss(req.a, req.body?.type, C.toId(req.body?.id), req.body?.note); res.json({ message: 'Report dismissed.' }); });
router.get('/posts', (req, res) => res.json(M.posts(req.a, req.query)));
router.put('/posts/:id', (req, res) => { M.setPost(req.a, id(req), req.body || {}); res.json({ message: 'Saved.' }); });
router.delete('/posts/:id', staff, (req, res) => { M.erase(req.a, id(req)); res.json({ message: 'Deleted for good.' }); });
router.post('/:type(post|comment|project)/:id/remove', (req, res) => { M.remove(req.a, type(req), id(req), req.body?.reason); res.json({ message: 'Removed. The student was told why.' }); });
router.post('/:type(post|comment|project)/:id/restore', (req, res) => { M.restore(req.a, type(req), id(req)); res.json({ message: 'Put back.' }); });

router.get('/channels', (req, res) => res.json({ channels: D.channels(req.a), icons: M.ICONS, categories: C.CATEGORIES }));
router.post('/channels', (req, res) => res.status(201).json({ message: 'Channel created.', slug: M.createChannel(req.a, req.body || {}) }));
router.put('/channels/:id', (req, res) => { M.editChannel(req.a, id(req), req.body || {}); res.json({ message: 'Saved.' }); });
router.put('/channels/:id/move', (req, res) => { M.moveChannel(req.a, id(req), req.body?.direction); res.json({ message: 'Moved.' }); });
router.delete('/channels/:id', (req, res) => { M.deleteChannel(req.a, id(req)); res.json({ message: 'Channel deleted.' }); });

router.get('/members', staff, (req, res) => res.json(M.members(req.a, req.query)));
router.post('/members/:id/warn', staff, (req, res) => { M.warn(req.a, id(req), req.body || {}); res.json({ message: 'The student was warned.' }); });
router.post('/members/:id/suspend', staff, (req, res) => { M.suspend(req.a, id(req), req.body || {}); res.json({ message: 'Suspended. The student was told why.' }); });
router.post('/members/:id/reinstate', staff, (req, res) => { M.reinstate(req.a, id(req)); res.json({ message: 'The suspension has ended.' }); });
router.put('/members/:id/moderator', staff, (req, res) => { M.setModerator(req.a, id(req), C.flag(req.body?.on)); res.json({ message: C.flag(req.body?.on) ? 'This student is a moderator now.' : 'This student is no longer a moderator.' }); });
router.get('/analytics', staff, (req, res) => res.json(M.analytics(req.a, req.query)));
router.get('/log', staff, (req, res) => res.json(M.log(req.a, req.query)));

router.use(refusals);
module.exports = router;
