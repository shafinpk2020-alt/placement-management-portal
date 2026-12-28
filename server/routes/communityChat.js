'use strict';
/* MESKC CONNECT messages over ordinary requests. The live connection
   (realtime.js) uses the same rules in utils/community/chat.js, and the page
   falls back to these when it is offline from it. Members only: staff have no
   route into a conversation. */
const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { limits, as, refusals, id, noStore } = require('../utils/community/http');
const C = require('../utils/community/core');
const Chat = require('../utils/community/chat');

const router = express.Router();
router.use(requireAuth, noStore, as(C.requireMember));

router.get('/', (req, res) => res.json(Chat.list(req.a, req.query)));
router.get('/unread', (req, res) => res.json({ unread: Chat.unread(req.a.id) }));
router.post('/direct', limits.group, (req, res) => { const v = Chat.direct(req.a, C.toId(req.body?.user_id)); res.status(201).json({ conversation: Chat.open(req.a, v) }); });
router.post('/groups', limits.group, (req, res) => { const v = Chat.createGroup(req.a, req.body || {}); res.status(201).json({ message: 'Group created.', conversation: Chat.open(req.a, v) }); });
router.post('/lounge', limits.group, (req, res) => { const v = Chat.joinLounge(req.a); res.status(201).json({ conversation: Chat.open(req.a, v) }); });
router.put('/messages/:id/react', limits.react, (req, res) => res.json({ reactions: Chat.react(req.a, id(req), req.body?.emoji) }));
router.delete('/messages/:id', limits.react, (req, res) => { Chat.removeMessage(req.a, id(req)); res.json({ message: 'Deleted for everyone.' }); });
router.get('/:id', (req, res) => res.json({ conversation: Chat.open(req.a, id(req)), ...Chat.messages(req.a, id(req), req.query) }));
router.get('/:id/messages', (req, res) => res.json(Chat.messages(req.a, id(req), req.query)));
router.post('/:id/messages', limits.message, (req, res) => res.status(201).json({ message: Chat.send(req.a, id(req), req.body || {}) }));
router.put('/:id/read', (req, res) => res.json({ last_read_id: Chat.read(req.a, id(req), req.body?.upto) }));
router.put('/:id/mute', limits.react, (req, res) => { const on = C.flag(req.body?.on); Chat.setMuted(req.a, id(req), on); res.json({ muted: !!on }); });
router.put('/:id', limits.react, (req, res) => { Chat.rename(req.a, id(req), req.body?.title); res.json({ message: 'Saved.', conversation: Chat.open(req.a, id(req)) }); });
router.post('/:id/people', limits.group, (req, res) => { Chat.addPeople(req.a, id(req), req.body?.members); res.json({ message: 'Added.', conversation: Chat.open(req.a, id(req)) }); });
router.delete('/:id/people/:userId', limits.react, (req, res) => { Chat.removePerson(req.a, id(req), id(req, 'userId')); res.json({ message: 'Removed.', conversation: Chat.open(req.a, id(req)) }); });
router.post('/:id/leave', limits.react, (req, res) => { Chat.leave(req.a, id(req)); res.json({ message: 'You left the conversation.' }); });

router.use(refusals);
module.exports = router;
