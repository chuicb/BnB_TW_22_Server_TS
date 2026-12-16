# BnB TW v22 — Server (TypeScript) + Reverse Engineering

- `server/` — TypeScript + Bun 1.4.5 + SQLite server skeleton for the Taiwan v22 client
  (login → channel → lobby → room → game start). See `server/README.md` and
  `server/ASSUMPTIONS.md`.
- `reverse/` — Packet/asset reverse-engineering documentation, extraction
  scripts, and machine-readable opcode registry. See `reverse/README.md`.

Real-client test (same machine): start the server, then launch the client
with `CA.exe 127.0.0.1` (port 3838 is hard-coded in the client).
