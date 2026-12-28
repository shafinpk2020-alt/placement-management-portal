# MESKC CONNECT

*Connect. Share. Learn. Grow Together.* The student community inside the placement portal: a feed with channels, project teams, live messages, profiles, a leaderboard and moderation. It uses the portal's own accounts, database, notifications, photos, events and design.

## Who can do what

| Person | Access |
|---|---|
| Student | Joins by choice after reading the guidelines. Posts, comments, projects, messages, profile, settings. Can leave at any time. |
| Student moderator | Chosen by the placement cell. Also sees reports about posts, comments and projects, can remove or put back content, pin posts, close comments and manage channels. |
| Officer | Nothing, until the placement cell ticks **MESKC Connect: Community Moderation** in *Officer and module hub*. Then reads the feed, posts announcements, and moderates: reports, members, warnings, suspensions, activity, audit log. |
| Placement cell | The same as a permitted officer, and chooses moderators. |
| Recruiter | No access, and no menu entry. |

Staff have no page or address that opens a private conversation. A reported message reaches them only as the words sent with the report. Messages are not end-to-end encrypted: somebody with access to the server's database file could read them.

## Running it

```powershell
npm install
npm start
```

`npm install` adds the one new package, `socket.io`. The tables are made by themselves at the next start. The live connection uses the same port as the portal. Behind a proxy, let `/socket.io/` through with WebSocket upgrades; without them the connection falls back to ordinary requests. Run one server process: who is online is kept in its memory.

Nothing is invented: the community starts with nine channels, one community chat and no posts.

## Database

`server/community_schema.js` runs at every start and only adds what is missing (`CREATE TABLE IF NOT EXISTS`). No existing table is changed, renamed or emptied. It adds 29 tables, all named `community_…`:

- **People:** members (joining, settings, warnings, suspension), moderators, connections, blocks
- **Feed:** channels, channel follows, posts, tags, mentions, comments, likes, saves, views, poll, poll options, votes
- **Projects:** projects, skills, team members, applications, updates
- **Messages:** conversations, conversation members, messages, reactions
- **Shared:** files, points, reports

Foreign keys, checks, unique rules (one like, one vote, one request, one connection each) and indexes are in the database itself. Notices go to the portal's `notifications` table and moderation decisions to `officer_activity_logs`; a finished project can be added to the existing `student_projects` for verification.

To remove the feature, take the community lines out of `server/index.js`. The tables can stay: nothing else reads them.

## API

All addresses start with `/api/community` and need the portal's sign-in. Refusals carry `{ error, code }`, with code `join`, `suspended` or `none`.

| Area | Addresses |
|---|---|
| Joining | `GET /status`, `POST /join`, `POST /leave`, `GET` `PUT /settings` |
| Discovery | `GET /home`, `GET /search`, `GET /leaderboard`, `GET /channels`, `PUT /channels/:slug/follow` |
| Posts | `GET` `POST /posts`, `GET` `PUT` `DELETE /posts/:id`, `PUT /posts/:id/like`, `/save`, `/vote`, `POST /posts/:id/share`, `GET /posts/:id/engagement` |
| Comments | `GET` `POST /posts/:id/comments`, `PUT` `DELETE /comments/:id`, `PUT /comments/:id/like`, `/helpful` |
| Files | `POST /files`, `GET` `DELETE /files/:id` |
| People | `GET /people`, `/people/lookup`, `/people/suggested`, `/people/:id`, `PUT` `DELETE /people/:id/connect`, `/block`, `POST /reports` |
| Projects | `GET` `POST /projects`, `GET` `PUT` `DELETE /projects/:id`, `POST` `DELETE /projects/:id/applications`, `PUT /projects/:id/applications/:appId`, `DELETE /projects/:id/team/:userId`, `POST /projects/:id/leave`, `/updates`, `/complete`, `/showcase`, `PUT /projects/:id/owner`, `/stage` |
| Messages | `GET /chat`, `/chat/unread`, `POST /chat/direct`, `/chat/groups`, `/chat/lounge`, `GET` `PUT /chat/:id`, `GET` `POST /chat/:id/messages`, `PUT /chat/:id/read`, `/mute`, `POST /chat/:id/people`, `/leave`, `DELETE /chat/:id/people/:userId`, `PUT /chat/messages/:id/react`, `DELETE /chat/messages/:id` |
| Moderation | `GET /manage/reports`, `/posts`, `/channels`, `/members`, `/analytics`, `/log`, `POST /manage/reports/dismiss`, `POST /manage/(post\|comment\|project)/:id/remove`, `/restore`, `PUT` `DELETE /manage/posts/:id`, `POST /manage/channels`, `PUT` `DELETE /manage/channels/:id`, `PUT /manage/channels/:id/move`, `POST /manage/members/:id/warn`, `/suspend`, `/reinstate`, `PUT /manage/members/:id/moderator` |

## Live connection

`server/realtime.js` runs Socket.IO on the portal's server. `public/js/components/connect_live.js` opens one connection for a signed-in member and follows signing in and out.

- **Sign-in:** the page sends its token when it connects. The token, the account and the membership are checked then, again for every action, and once a minute. Signing out, a new password or a suspension ends the connection.
- **Permission:** every action looks up the conversation's members in the database. Updates are sent to those people only, never to a room named after a conversation.
- **Page to server:** `send`, `react`, `delete`, `read`, `typing`, `open`, each with an answer `{ ok, … }` or `{ ok: false, status, error }`.
- **Server to page:** `message`, `message:reactions`, `message:deleted`, `read`, `typing`, `presence`, `notifications`, `post`, `conversation:gone`, `blocks`, `ended`.
- **Without it:** messages go over ordinary requests, and the page looks for news every eight seconds. Each message has an ID made by the page, so sending again never makes a second copy.

## Rules worth knowing

- **Files:** PDF, Word, PowerPoint, text, PNG, JPG, WebP, up to 10 MB each, 4 for each post, project or message, 200 MB for each student. The content is checked, not just the name. They open only for people who may see the post or conversation.
- **Points:** given when others mark an answer as helpful, when three students like or save a resource, when three students join a discussion, and for project teamwork. Each counts once, with a daily limit and a limit between the same two people, and they are taken back when content is removed.
- **Suggestions, trending and "For you"** follow fixed rules (shared skills, interests, department, recent activity). No AI is used, and the pages do not say so.
- **Limits:** posting, commenting, messaging, uploading and reporting are limited for each student.

## Tests

Run against a copy, never the real database (see `qa/api.security.test.js`), on a server started with `COMMUNITY_LIMIT_SCALE=20`, so that the tests do not run into the limits:

- `qa/community.test.js`: rules, permissions, live connection, files, projects, moderation (API)
- `qa/community_ui.test.js`: the pages, used by four students, staff and a recruiter in a browser
- `qa/community_pages.test.js`: every page at four widths, light and dark
