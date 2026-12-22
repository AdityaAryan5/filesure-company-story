# Company story · React interface

Run npm run dev for development or npm run build followed by npm run preview for production review. After building, run node work/preview.mjs to create the offline outputs. CompanyStory-final.html opens directly offline. Load JSON accepts UTF-8 files up to 10 MB and 100,000 rows. Sample restores the bundled data. The native chart buttons share the selected financial year and use independent linear scales calculated from the full reporting history. Tab enters each plot at the selected year. Use the arrow keys, Home and End within its visible range. The range buttons change pages. View evidence and the skip link move focus to the details. A persistent status region announces selections and stays visible on narrow screens. The pure TypeScript engine remains in src/domain.

## Browser review

Open outputs/ResponsivePreview-final.html and select 1440, 390 and 320. The preview measures page overflow, multi-line ticks, label bounds, alignment and collisions after rendering. Check the chart visually as well. For the sample, look for single-line 1200 and −40 ticks, small nonzero values 8.91 and 0.77 in lakh, and a distinct gap. Navigate to older years and confirm the scale remains fixed. Use the revision and verification shortcuts to inspect both versions and the flagged figures. Check same-day director filings, both ordering options, keyboard focus and the two warnings before expanding evidence. Automated tests cover processing, static rendering and jsdom interactions. Verify browser geometry, touch and screen-reader speech manually.


## Getting started

Node.js 22 is recommended.

```bash
npm ci
npm run dev
```

## Verification

```bash
npm test
npm run typecheck
npm run build
npm audit
```

Verified results:

- 40 automated tests passing across 6 test files.
- TypeScript strict checks passing.
- Production build successful.
- Portable package-lock.json included.
- npm audit reports zero known vulnerabilities.

## Deployment

This application is designed for static hosting.
Use `npm run build` as the build command and `dist`
as the output directory.

Only the contents of dist are needed on a static host. Asset references are relative. The two HTML files in outputs work separately from dist. The preview script expects the current single-entry Vite output.

The supplied fixture lives in public/filings.json. Integration tests read it directly. Use independent fixtures for other companies.

## Walkthrough

1. Call parseFilings(text) for JSON or processFilings(parsedObject) for an existing document. Catch SyntaxError for malformed JSON and TypeError for invalid document structure. Keep the input text for document-level errors. Empty arrays are valid.
2. normalize.ts validates each row with Zod, parses actual ISO or DD/MM/YYYY calendar dates, and validates YYYY-YY financial periods. Fiscal years are keyed by start year. Source keys refer to zero-based positions in this load only. Treat source objects as read-only. Raw evidence is referenced without writing to the input.
3. A filing currency takes precedence over the document currency. Missing currency defaults to INR. Any explicit declaration other than trimmed case-insensitive INR is flagged for monetary forms, with no exchange-rate assumptions. Convert rupees, lakhs and crores using 1, 100000 and 10000000. Check integer paise before returning numeric rupees. JSON numeric precision already lost at parsing cannot be recovered. Only finite numbers are accepted. No numeric strings. Invalid individual metrics remain null. Profit margin is a percentage and is absent for zero revenue.
4. Collapse only equivalent JSON objects after normalizing a valid filed date and sorting object keys recursively. Retain every source key. A repeated ID with different content excludes the affected records from the summary, loan checks and financial selection, including cross-period conflicts. When deep nesting or a non-finite number prevents comparison, preserve each row separately. Dates order events, never filing IDs. Unplaced evidence includes undated and rejected records. Generic forms are preserved.
5. financials.ts uses all readable Accounts periods to establish coverage. Missing years have no source record. Check surrounding years and the full registry for context. Select equivalent results once or a uniquely later explicitly revised version with distinct ID. No guessing across unresolved conflicts, unknown chronology or rejected competing accounts. No backfill across versions. See versions for original accounts, selected.refs for displayed evidence, and refs for all related rows.
6. story.ts builds filing-date events and a concise factual narrative. Use timeline(story.filings,true) for newest first. Highlights carry separate years and source keys. The overview uses these statements directly. Date-only evidence describes filing dates. Presentation should retain flags on comparisons and avoid growth claims from questionable figures.
7. findings contains processing notes, invalid fields, coverage gaps and verification items. warnings is the verification subset. Look up row keys in story.sourceByKey. Avoid using filing IDs as unique UI keys.

## Evidence and validation

The original decoded JSON text is available for download while the report is loaded, even for malformed JSON. Loading another file or restoring the sample replaces it. No uploaded data leaves the browser. Parsed evidence may change numeric spelling or precision. It renders on expansion, with up to 8 levels, 240 visited values, 512 characters per string and 12,000 output characters. Non-finite numbers receive a marker. The download retains original whitespace, numeric tokens and a UTF-8 BOM. Invalid UTF-8 and oversized files are rejected before a text copy is available.

Revenue and capital may be zero. Loans and raised amounts must be positive. Negative profits remain losses. Share allotments require positive safe integer counts to support a fundraising claim. A date before 1 April of the stated financial year prompts review without implying non-compliance. We do not infer legal deadlines. A partial revision identifies unusable metrics and never fills them from another version.

The timeline shows 12 groups at a time. Same-day director groups show three entries before expansion. Expanded groups, findings, evidence and chart shortcuts use pages of ten. A render error leaves the source download and sample recovery available.

## Heuristics

Pass { jump: 10, neighborRatio: 5 } as the optional second argument to either entry point to reproduce defaults. jump must exceed 1 and neighborRatio must be at least 1. Require three consecutive positive revenues. The middle figure must be at least jump times larger or smaller than both neighbors, and larger neighbor / smaller neighbor must not exceed neighborRatio. Both comparisons include equality. Real disruptions can trigger false positives. Missing neighbors, endpoints and persistent scale errors can escape detection. Profit shares the reported unit and supplies no independent unit check.

Group positive loan amounts by exact INR and lender with whitespace collapsed and case ignored. Flag early repayments preceding the earliest dated registration once per group. Matching amounts may belong to different loans. Missing registrations or filing delays may explain the dates. No balance is inferred. Neither rule rewrites data.

## Limits

Assumes one company, exact recognized form names and a single Accounts series per period. Synchronous in-memory processing, tested with 10,000 separate events and a group of 30,000 director filings. No streaming, external documents or legal verification. Thresholds are illustrative. No deployment performed.
