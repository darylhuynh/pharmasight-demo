# Pharmasight demo

Hosted proof of concept for Pharmasight, an evidence platform that curates treatment options, clinical trials, and drug information from trusted sources.

**Live site:** https://darylhuynh.github.io/pharmasight-demo/ (after GitHub Pages is enabled, see below)

The demo follows the caregiver persona: Irene Au, signed in, researching her mother's ALK-positive lung cancer treatment (alectinib, then lorlatinib, then trastuzumab deruxtecan). Start with the **Guided demo** button in the bottom-right corner.

> For information only. Not a medical recommendation.

## What is real

Every clinical number on screen was collected from official sources (ClinicalTrials.gov, FDA labels, approval letters, and reviews via openFDA and Drugs@FDA, PubMed, and CMS Medicare spending data), archived with a SHA-256 hash, and re-verified against that archive before publishing. Each number opens an evidence drawer with the verbatim source passage and a link to the original.

What is simulated: there is no backend. Sign-in, search history, consent, virtual patients you add or edit, and comments are saved in your browser. Community posts and comments are fictional. The virtual patient "Mom" uses approximate month-and-year dates and no direct identifiers, and is loaded from a static file only for this demo.

## How this repository is produced

This repository holds only the static web app and its generated data (`public/data/*.json`). The design document, the data pipeline, and the raw source archive live in the private `pharmasight` repository, which publishes here with:

```bash
poc/scripts/publish-demo.sh /path/to/pharmasight-demo --rebuild
```

Change the app or data there and republish, rather than editing this repository directly.

## Run locally

```bash
npm ci
npm run dev
```

## Deploy

`.github/workflows/pages.yml` type-checks, builds, and deploys to GitHub Pages on every push to `main`. One-time setup: Settings, Pages, Build and deployment, set Source to **GitHub Actions**.

## Data sources and terms

- ClinicalTrials.gov, openFDA, Drugs@FDA, FDA documents, and CMS data are U.S. government works in the public domain.
- PubMed abstracts are not republished; the site shows short quoted facts with citations and links to PubMed.
- AI-training crawlers are opted out through `robots.txt`, `noai` meta tags, and a TDM reservation.
