# CampusConnect frontend

Import the GitHub repository in Vercel. Choose master as the production branch, frontend as the root directory, Vite as the framework and Node 22.x. The included vercel.json sets npm ci, npm run build, dist and the SPA fallback for /organizer.

Set VITE_API_URL=https://mock-esi9.onrender.com for Production and Preview before building. Redeploy after changing it. Never expose Supabase keys through Vite.

For local development with Node 22.12 or later, copy .env.example to .env.local in this directory, run npm ci and npm run dev. For tests run npm run build followed by npm test with Edge installed. Set LIVE=1 to include the read-only Render smoke test against the seeded demo data. Set BROWSER_CHANNEL=chrome to use installed Chrome instead.

The default student is a shared demo attendee. Profile accepts an existing attendee UUID. Registration and cancellation persist in the configured backend. Anyone who can select a student can also cancel their registrations. The role switch and ID selectors are UI filters only. This unauthenticated API returns attendee emails with rosters. Use demo data only.

Organizer views support event inspection, roster search and CSV export. The API supplies no date, venue, category, event mutation or admin endpoints. Seat counts come from the exact registration count returned with each roster. Refresh, refocus the window or complete a registration to reload. Capacity checks on the server are separate from insertion, so concurrent requests can race.
