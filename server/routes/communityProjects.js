'use strict';
/* MESKC CONNECT Project Collaboration. Rules: utils/community/projects.js */
const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { limits, as, refusals, id, noStore } = require('../utils/community/http');
const C = require('../utils/community/core');
const J = require('../utils/community/projects');

const router = express.Router();
router.use(requireAuth, noStore);
const reader = as(C.requireReader);
const member = [as(C.requireMember), limits.project];
const answer = (req, res, message) => res.json({ message, project: J.detail(req.a, id(req)) });

router.get('/', reader, (req, res) => res.json({ ...J.list(req.a, req.query), categories: J.CATEGORIES }));
router.post('/', member, (req, res) => { const made = J.create(req.a, req.body || {}); res.status(201).json({ message: 'Project published.', project: J.detail(req.a, made) }); });
router.get('/:id', reader, (req, res) => res.json({ project: J.detail(req.a, id(req)), categories: J.CATEGORIES }));
router.put('/:id', member, (req, res) => { J.edit(req.a, id(req), req.body || {}); answer(req, res, 'Saved.'); });
router.delete('/:id', member, (req, res) => { J.remove(req.a, id(req)); res.json({ message: 'Project deleted.' }); });
router.post('/:id/applications', member, (req, res) => { J.apply(req.a, id(req), req.body || {}); res.status(201); answer(req, res, 'Your request was sent.'); });
router.delete('/:id/applications', member, (req, res) => { J.withdraw(req.a, id(req)); answer(req, res, 'Your request was withdrawn.'); });
router.put('/:id/applications/:applicationId', member, (req, res) => { J.decide(req.a, id(req), id(req, 'applicationId'), req.body || {}); answer(req, res, req.body.decision === 'accept' ? 'Welcome them in the team chat.' : 'The student was told.'); });
router.delete('/:id/team/:userId', member, (req, res) => { J.removeMember(req.a, id(req), id(req, 'userId')); answer(req, res, 'Removed from the team.'); });
router.post('/:id/leave', member, (req, res) => { J.leave(req.a, id(req)); answer(req, res, 'You left the team.'); });
router.put('/:id/owner', member, (req, res) => { J.handOver(req.a, id(req), C.toId(req.body?.user_id)); answer(req, res, 'The project was handed over.'); });
router.post('/:id/updates', member, (req, res) => { J.update(req.a, id(req), req.body || {}); res.status(201); answer(req, res, 'Update posted.'); });
router.post('/:id/complete', member, (req, res) => { J.complete(req.a, id(req), req.body || {}); answer(req, res, 'Congratulations on finishing the project.'); });
router.put('/:id/stage', member, (req, res) => { J.setStage(req.a, id(req), req.body?.stage); answer(req, res, req.body.stage === 'closed' ? 'Project closed.' : 'Project opened again.'); });
router.post('/:id/showcase', member, (req, res) => { const made = J.toShowcase(req.a, id(req), req.body || {}); res.status(201).json({ message: 'Added to your Project showcase. An officer will verify it.', project_id: made, project: J.detail(req.a, id(req)) }); });

router.use(refusals);
module.exports = router;
