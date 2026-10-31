# Local and CI database (ticket 80, ADR-0008): the Postgres major Neon runs, with PostGIS from the PGDG packages the
# official image already trusts, plus pgTAP and pg_prove for `pnpm test:db`. Development and tests only; Neon provides
# PostGIS itself. The official image is multi-architecture (postgis/postgis has no arm64 build).
FROM postgres:17-bookworm
RUN apt-get update \
  && apt-get install -y --no-install-recommends postgresql-17-postgis-3 postgresql-17-pgtap \
     libtap-parser-sourcehandler-pgtap-perl \
  && rm -rf /var/lib/apt/lists/*
