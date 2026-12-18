# Evaluation

Run with `npm test` (in-memory database, synthetic PDFs, no model key). Last local run: 26 of 26 passed (the table lists the main checks; the rest cover chat history, ZIP import and client deletion).

| # | Input | Expected | Observed |
|---|---|---|---|
| 1 | Upload a text invoice | Acknowledged as queued, later Ready | Pass |
| 2 | That invoice | Vendor, number, currency, total, 2 rows with page and box | Pass |
| 3 | Invoice printing 1,900 for rows adding to 1,500 | Printed total kept, mismatch warning | Pass |
| 4 | Same bytes renamed; same name with new bytes | Duplicate ignored; new document added | Pass |
| 5 | Damaged PDF, text file, good PDF in one batch | Damaged fails at extraction, text refused, good one Ready | Pass |
| 6 | Simulated indexing error | Requeued, Ready on attempt 2, clause stored once | Pass |
| 7 | Job left in processing for an hour | Recovered to Ready | Pass |
| 8 | Deadline clause on page 3, similar clause on page 1 | Page 3 passage ranked first, with section | Pass |
| 9 | "What is the CEO salary?" | Not found | Pass |
| 10 | Same question twice, then a new upload | fresh, reused, fresh; new file in evidence | Pass |
| 11 | Same steel question in two workspaces | Each sees only its own supplier | Pass |
| 12 | Unassigned member and other firm on client routes | 404 everywhere | Pass |
| 13 | A ZIP of three client folders, imported twice | Clients created once; second import adds nothing; stray files reported | Pass |
| 14 | Chat: new chat, follow-up, another user opens the thread | Same thread for follow-ups; other users get 404 | Pass |
| 15 | "is there anything in <name>", a question naming a file | Filler words ignored; the file is found even if its name is not in its text | Pass |

Failure found and fixed: check 11 first failed because the evidence for a matching invoice row did not name the seller (printed at the top of the page). Evidence now carries each document's extracted seller and bill-to party.

## Manual checks with live Sarvam and Supabase

- Text PDF upload and question answering with page citations: worked.
- The supplied test pack (Firm_A.zip folders, the 24-page agreement, the register): imported by folder, and the questions in its expected_results.json were answered correctly (checked by hand).
- Handwritten file: read correctly (checked by hand).

## Not yet verified

- Whether handwritten or unclear regions are flagged for review.
- Invoice fields and total warnings on real scanned bills.
- The deployed site.

## Limitation to address next

Search matches words, not meaning, apart from a small synonym list and model-suggested search words. Adding embeddings beside full-text search would catch paraphrased questions. Without a model, conflicting or amending clauses are listed but not explained.
