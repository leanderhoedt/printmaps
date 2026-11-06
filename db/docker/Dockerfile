# Local and CI database (tickets 80 and 88, ADR-0008): the Postgres major Neon runs (18 on project print-maps), with
# PostGIS from the PGDG packages the official image already trusts, plus pgTAP and pg_prove for `pnpm test:db`.
# Development and tests only; Neon provides PostGIS itself (3.6 there, the PGDG minor here; docs/review/NEON-CUTOVER.md). The official image is multi-architecture (postgis/postgis has no arm64 build).
FROM postgres:18-bookworm
RUN apt-get update \
  && apt-get install -y --no-install-recommends postgresql-18-postgis-3 postgresql-18-pgtap ca-certificates \
     libtap-parser-sourcehandler-pgtap-perl \
  && rm -rf /var/lib/apt/lists/*
