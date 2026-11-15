# Claim evidence uploads: threat model (ticket 98, 2026-11-15)

Baseline: the OWASP File Upload Cheat Sheet. What a claimant sends is untrusted; editors open it. The aim is that no
sent file can run code, phish an editor, reach another claim or the public, or stay longer than its retention.

| OWASP control | How it holds here | Where |
|---|---|---|
| Allow-list of types, by content | JPEG, PNG and PDF only, recognised by their first bytes; the name and the browser's MIME type are never trusted | `lib/claim-documents.ts` `readDocument`, `lib/media/process.ts` `sniff` |
| Validate the file's structure | Images decoded with pixel limits and made anew without metadata (content disarm). PDFs: a whole PDF (header, `%%EOF`), not encrypted, no active content (JavaScript, launch, import, submit, remote go-to, embedded files, rich media, XFA), also behind `#xx` escapes and in Flate object streams (inflated within 20 MB a stream, 50 MB a file); an object stream it cannot read is refused | `lib/pdf-check.ts` |
| Antivirus / sandbox | ClamAV's daemon in its own container; the app sends bytes over TCP (INSTREAM) and reads one line: it never sends a path or URL. Infected, error, timeout (15 s) or no scanner: refused, nothing stored (fail closed) | `lib/malware-scan.ts`, compose `scanner`, CI |
| File size limits | 4 MB a file (checked before the body is read and again on the bytes); three per claim; five pending claims per account | upload route, migrations 0013, 0043 |
| Rename on storage | A fresh UUID key with the extension the bytes decided; the sent name, cleaned, is only shown | `claim_documents.object_key` |
| Store outside the web root, private | Evidence store apart from media (`evidence/`; a separate R2 bucket in production); never served by the media route | `lib/media/store.ts`, ADR-0011 |
| Authentication and authorisation | Upload: the claimant's own pending claim, checked in the database before the file is read. Open: stepped-up staff (Proxy, route, database), for the claim named in a link signed for that claim, document and editor, valid five minutes | migrations 0043, 0045 |
| No execution, no inline rendering | A PDF is always `attachment; filename="claim-document.pdf"`; images `inline` under `default-src 'none'; sandbox`; `nosniff`; `no-store`; `same-origin` resource policy; no referrer | `documentResponse` |
| Audit | Added (`claim.document_added`, with how it was checked) and opened (`claim.document_opened`), ids only | migration 0045 |
| Retention | Deleted with the files 90 days after the decision; rows gone with an account leave no file (orphan sweep) | `claim_documents_purge`, `claim_document_orphans` |
| SSRF | Nothing is fetched from a URL a user gives; the scanner address comes from configuration (`tcp://host:port` only) | `scannerAddress` |

**Residual risk.** A clean scan is not proof of safety: ClamAV misses new or targeted malware, and a PDF reader may have
flaws the structural check does not cover. A PDF is therefore never shown in the browser's own viewer; editors open it
with their own PDF reader (kept up to date) or, better, ask for an image. **Production:** no scanner is provisioned, so
production takes images only until a private ClamAV service reachable only from the app is approved and verified (ticket
66's gate).
