# ClinicFinder (clinicfinder.co.za)

## Hard rule: never make up medical or facility information

Set by Garth on 2026-12-26. It overrides SEO, page depth, completeness and deadlines.

Our reader has limited resources. A wrong listing costs them taxi fare, a day's pay, or
care they needed. **If we do not have a source, we do not publish it.**

1. **Every fact about a facility needs a source for that facility.** This covers services,
   hours, public or private status, address, phone, staff, queues, prices, transport,
   referrals and equipment. Accepted sources: its own OpenStreetMap record, the Department
   of Health register, its own website, or its owner.
2. **A guess is never a fact.** "Clinics usually offer this" does not mean this clinic does.
   A guess may appear only where we hold evidence that the facility is public, kept apart
   from recorded services, and labelled as not confirmed with advice to phone first.
   Otherwise leave it out. This applies to visible text, page descriptions, structured
   data, search, share text, counts and all three languages.
3. **Never write "verified", "confirmed" or "checked" unless someone checked that fact
   against a named source.** An import date is not a verification date.
4. **Do not write facility text from general knowledge.** Record the source URL and the
   date checked beside any handwritten facility text.
5. **General medical guidance needs a named, authoritative source** (for example the
   National Department of Health, NICD or WHO).
6. **Missing is better than wrong.** Say "we do not have this information" and tell the
   reader to phone.
7. **If you find an unsourced claim, tell Garth and remove or label it.** Do not copy,
   translate or build on it.
8. **Never say a person reviews, supervises or approves the content.** Garth confirmed on
   2026-12-26 that nobody does before it is published. The site must say so.

### Why this rule exists

The first import gave every "clinic" a default set of services and marked it public.
Changes Addiction Rehab, a private residential centre, was published as a public walk-in
clinic with HIV testing, ARVs, TB treatment and emergency care until its owner complained.
Ten other pages carried invented queue times, taxi directions and staffing.

### Where this lives in the code

- `tools/service-basis.py` compares each service with the facility's own OpenStreetMap
  record and writes `src/data/service-basis.json`.
- `src/data/service-basis.ts` decides whether a service is shown as recorded, shown as
  not confirmed, or hidden. Never read `facility.services` directly in a page.
- `src/lib/source-gate.mjs` withholds every article sentence with a figure or phone number
  that is not in `src/data/medical-sources.json`. The old text is still in the page source,
  as the audit queue. On a page named in a claim's `pages`, none of the old medical text is
  published, only the sourced claims: the 2026-12-26 audit found about half the checked
  claims contradicted by the official source. **Text in the source files is not evidence: never copy it elsewhere.**
- A listing page (home, `clinics`, `services`, provinces) shows sourced facts where its template
  has `<div data-facts-here></div>`. The build fails if that page has no facts, so never remove
  the facts for a page without removing the placeholder.
- `tools/source-check.py` blocks a push that adds an unsourced figure. Never add sentences
  to `data/source-backlog.json` to get past it. The gate reads digits only, so a figure in
  words ("two weeks") and claims without figures still need you to apply this rule.

## The site is free and non-commercial

Garth confirmed on 2026-12-26: no charges, no ads, not run for profit. The terms page says so.
The Department of Health's data terms (https://dd.dhmis.org/terms.html) allow only
non-commercial use without written permission. Adding ads, affiliate links, sponsored listings
or paid features would break both, so ask Garth first.
