# Drag Race online: backend requirements (Supabase)

The game already has the whole Drag Race flow offline: racer name, player
list, search, the drag strip, timing slip and results. Online play only needs
a backend behind `src/net/dragNet.js`. Everything else in the game stays
offline.

## What you need to create

1. **A Supabase project** (free tier is enough to start).
   - Give me: the **Project URL** and the **anon (public) key**. Both are safe
     to ship in the app. Never send the `service_role` key.
2. **Anonymous sign-in turned on**
   (Authentication → Providers → Anonymous). Players get an invisible
   account per install: no email and no password, as you asked.
3. **The database tables and rules below** (one SQL script; I will give it
   ready to paste into the SQL editor).
4. **Realtime turned on** for the `challenges` table.

## Tables

| Table | Columns | Purpose |
|---|---|---|
| `players` | `id uuid` (= auth user id), `name text unique`, `car text`, `last_seen timestamptz` | Racer names, search |
| `challenges` | `id uuid`, `from_id`, `to_id`, `status` (`pending`, `accepted`, `declined`, `expired`), `start_at timestamptz`, `seed int`, `created_at` | Who challenged whom |
| `results` | `match_id`, `player_id`, `et real`, `trap real`, `rt real`, `jump bool` | Race results, later leaderboards |

Rules (row level security):

- Anyone signed in can read `players`. A player can only create or update
  their own row.
- Names are unique (case-insensitive) and 3-16 letters, digits or `_`.
- Challenges can be read only by the two players in them. Only the
  challenged player can accept or decline.
- A result can be written only by its own player, once per match.

## Realtime

- **Presence** on channel `drag:lobby`: who is online right now (the green
  dots in the list) and who is racing (orange).
- **Broadcast** on channel `drag:match:<id>`: each car sends its position
  about 10 times a second (`{t, d, v}`: time since green, metres, speed). The
  other car is drawn from these samples.
- The start time (`start_at`) comes from the server, so both phones show the
  green light at the same moment.

## Fair play (later, optional)

- An Edge Function can check results (ET and trap must match the car's
  speed samples) before they count for a leaderboard.

## How it plugs in

`SupabaseDragNet` will implement the same methods as `OfflineDragNet`
(`setName`, `listPlayers`, `search`, `challenge`, `onChallenge`,
`sendProgress`, `onProgress`, `finish`, `leave`). `dragNet()` returns it when
the URL and key are set, otherwise the offline version. Bots stay for
practice and are always marked **BOT**.

## Network note for the app

The Android app needs internet access only for this mode, and the hosts
`<project>.supabase.co` (REST and Realtime websockets).
