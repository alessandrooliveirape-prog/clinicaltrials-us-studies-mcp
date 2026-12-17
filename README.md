# ClinicalTrials.gov Studies & Pharma Pipeline Intelligence (MCP Ready)

Extract structured clinical study records from the official **ClinicalTrials.gov REST API v2** (500,000+ global trials) — fast, keyless, zero-proxy, and normalized into clean flat rows.

Built for **pharma & biotech competitive intelligence**, **CRO site selection**, **biotech investors**, **medical researchers**, and **AI agents (MCP)**.

## Why use this Actor?

- **Official ClinicalTrials.gov API v2**: Direct token-paginated JSON extraction with zero proxy cost and sub-3-second runs.
- **Targeted Clinical Filters**: Filter by medical `condition`, drug/`intervention`, `sponsor`, `location`, `status` (`RECRUITING`, `COMPLETED`, etc.), or general `searchQuery`.
- **Flattened, Analysis-Ready Schema**: Extracts `nctId`, `title`, `sponsor`, `status`, `phase`, `conditions`, `interventions`, `enrollment`, `primaryLocation`, dates, and direct `clinicaltrials.gov/study/<NCT>` links.
- **MCP & Automation Ready**: Ideal for LLM tool-calling, n8n, Make, Zapier, and automated weekly pharma pipeline trackers.

## Input Parameters

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `condition` | string | `""` | Disease or medical condition (e.g., `diabetes`, `lung cancer`) |
| `intervention` | string | `""` | Drug, biologic, or device name (e.g., `semaglutide`) |
| `sponsor` | string | `""` | Pharma company or institution (e.g., `Pfizer`, `Novartis`) |
| `searchQuery` | string | `""` | General keyword search across study fields |
| `location` | string | `""` | City, state, or country filter |
| `status` | string | `RECRUITING` | `ALL`, `RECRUITING`, `NOT_YET_RECRUITING`, `ACTIVE_NOT_RECRUITING`, `COMPLETED`, or `TERMINATED` |
| `maxItems` | integer | `50` | Maximum studies to extract (`1` to `5000`) |

## Sample Output

```json
{
  "nctId": "NCT06640309",
  "title": "Phase 3 Study of Example Drug in Adults With Rheumatoid Arthritis",
  "sponsor": "Example Biopharma Inc.",
  "status": "RECRUITING",
  "phase": "PHASE3",
  "conditions": "Rheumatoid Arthritis",
  "interventions": "DRUG: Example-101; DRUG: Placebo",
  "enrollment": 450,
  "primaryLocation": "Boston, Massachusetts, United States",
  "studyUrl": "https://clinicaltrials.gov/study/NCT06640309",
  "scrapedAt": "2026-12-17T07:35:00.000Z"
}
```

## Pricing & Data Source

Uses **Pay-Per-Event (PPE)** pricing so you only pay for the exact clinical trial records delivered. Data is retrieved live from the public US National Library of Medicine **ClinicalTrials.gov** API v2 (`https://clinicaltrials.gov/api/v2/studies`). This Actor is an independent tool and is not affiliated with NIH or NLM.
