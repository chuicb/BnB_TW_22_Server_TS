# Semantics 07 gapfill evidence (Phase 3A)

## Delegate deep-read

All 18 recv delegates and 9 send callers in
`analysis/semantics_07_coordinator_gapfill.json` were read in full
(body + caller-of-caller joins), VA+line per field in
`docs/families/07-coverage-gapfill.md`. Headline corrections to the
Phase-1/2 sequences:

- recv 29: `string string u16 u16` is really `string, string,
  u16(discarded), u16[8]` (loop L178467-178468).
- recv 32: not one layout — u8 subtype; lobby intercepts 1
  (CPracticeDlg) / 3 (DlgPcRoom), base handles 0 (+string message).
  The old CStage row's 47 reads were LABEL_14 secondary-handler
  aggregation; now `u8 string`.
- recv 48: was empty-read; 4-hop vtable+228 chain ends in
  sub_529E8D: `u8 flag, [u8, u32 discarded, u32 ipv4, u16 port]`.
- recv 78: `u32 count, loop(u8 slot, u32, string)` into a 12-entry
  28-byte-stride table (p_n4), not a flat 4-field packet.
- recv 250: per-slot conditional reads + feature-30-gated
  anniversary u16/string; present=0 still reads the gated u16.
- recv 251-254 + send 304-306 are one couple family (proposal
  dialog, result-code table sub_5BAE51, LeaveCouple), proved by
  dialog classes/strings, not just opcode clustering.
- recv 267: `u8 ok, [u32 count, string, string[count]]`.
- send 69: cache-miss request (600 s TTL), inferred recv 65 fill.
- send 305 accept flag proved by CCoupleProposeMsgDlg buttons.

Confidence: semantic inferred 14->24 / unknown 13->3; fields
62 unknown -> 65 fields proved 18 / inferred 33 / unknown 14.
Remaining unknown fields are discarded reads (29, 48), unnamed
table/entry values (78, 234, 251, 252, 267 first string, 29
strings), and send 74/323 global/category bytes. Remaining unknown
rows send 74/296/311 have no strings/dialogs at any caller level.

## Extractor delegate-following (`scripts/extract_s2c.py`)

Root causes of the Phase-2 "28 empty-read delegate misses" plus
aggregation errors, and the bounded fixes:

1. Depth: expansion stopped at depth<2 while the reader test
   recursed to depth 3; opcode 48's chain is 4 hops
   (vtable+228 -> sub_4B1331 -> sub_4B71A3 -> sub_4B9CED ->
   sub_529E8D). Now depth<=4 with a 32-expansion per-segment
   budget and per-path cycle guard (sibling re-expansion allowed).
2. Cache poisoning: `function_reads_packet` cached a provisional
   False before recursing and cached depth-truncated results, so
   reader status depended on visit order. Now DFS depth<=6, only
   untruncated results cached.
3. Packet-argument filter: a delegate is followed only if the call
   passes a variable used as a read-primitive packet argument in
   the segment/body (plus handler/delegate formal-parameter names,
   since IDA names vary: i/a2/n8; member packet `*(a1+108)` works
   via identifier extraction). Unrelated reader calls in the same
   segment are no longer aggregated.
4. Re-dispatch skip: calls to known stage/secondary handler
   entries, or cursor-reset (`packet[7]=0`) + u16-dispatcher
   targets, are recorded as `skipped: redispatch` instead of
   expanded (they have their own rows). A u16 *subtype*
   sub-dispatcher without reset is still followed. This removes
   the opcode-32 47-read aggregation (now 2) and similar.
5. Virtual calls: broader cast patterns, correct call-paren
   argument extraction, stage-vtable resolution only at depth<=2
   with packet argument required.
6. Interleaving: delegated reads are inserted at the call site,
   not appended after segment reads (wire order). Loop-carried
   reads carry `loop_hint` in the JSON (sequence still lists each
   primitive once per source line; conditional reads remain
   flattened in source order — documented in docs/04 §8).

## Results (331 rows, same row keys)

- Empty-read rows: 69 -> 63. Filled 9: recv 48 x4 stages
  (`u8 u8 u32 u32 u16`), recv 65, recv 75, recv 261 x3.
- 3 rows became empty by design (old reads were aggregation):
  CPrepareStagePractice default, CSelectServerStage default
  (base fallthrough), secondary 199 via sub_5C279C (re-dispatch
  to sub_58EBFE; recorded as skipped delegate, not a signal).
- 17 further sequences changed: deeper delegates (63, 76, 188,
  194, 220, 221, 224, 256, login 4), interleaving reorders
  (113, 126, 127, 153), sibling re-expansion (141), aggregation
  removal (32: 47->2, secondary 199: 12->2).
- Total extracted reads 1404 -> 1267 (aggregation removal exceeds
  newly followed delegates; sequences are less misleading, not
  merely longer).
- Remaining 63 empty: typed-handler usage rows 8, UDP 4,
  default/None fallthrough, true signals (dialog/state only,
  e.g. recv 117 BanCauseNoChief), and the 3 by-design above.
  No remaining empty row has an unfollowed packet delegate that
  this method can prove; direct-buffer/member-packet readers
  without a packet argument remain a known blind spot.

## Idempotency

`python3 scripts/extract_s2c.py` run twice consecutively;
sha256 byte-identical for all four outputs:
analysis/s2c_packets.json 8ccf70f2d7979aca174174772c9c8da26c54291548faa8bbfd33002298ec01ee,
analysis/s2c_packets.csv a80f5265b6326c3430bf2a69166fc497579c98cb6d2463b11e0c4fc1385f899f,
docs/04-server-to-client-packets.md 307b1717fb1c233c1935846ce2da1939814b088861e4a3e8acac3f8ced5a3790,
evidence/s2c-evidence.md b699e9c8c6b61ad9fc688d5e5badde6cad5e2ad150d946d32e1c46688d4d5b41
(unchanged from before: row/opcode counts identical).
docs/04 is script-generated, so it was regenerated by the same run;
no hand edits. Registry/README/docs03/06/07 and other family JSONs
were not touched (coordinator integration); semantics_summary.json
and opcode_registry will change on the next apply_semantics run.
