# Production delivery

Production builds remove Sentry SDK internal debug statements with the matching
webpack tree-shaking option and Next.js compiler definition for Turbopack. Error
capture, tracing and Sentry Logs keep their existing runtime configuration.
Rebuild without the debug-removal settings for internal SDK debugging.

A successful `CI` completion for a push to `main` triggers `.github/workflows/production-delivery.yml` through `workflow_run`. After checking which files changed, the workflow calls the shared `production-prebuilt-pipeline.yml`, which runs every stage below. After secret scanning, it calls the trusted workflow in public `tsilva/.github`, pinned to a reviewed full commit SHA. The privileged job checks out only the shared implementation, rechecks the same latest main commit's already successful CI, and syncs its fixed Production allowlist. A separate GitHub Actions job builds the exact commit, stages its prebuilt artifact on Vercel, verifies that deployment, then promotes it to production. Vercel's automatic Git deployments remain disabled so they cannot race synchronization.

Automatic delivery accepts only successful main-push CI from this repository,
for the same SHA as the delivery run and the current head of `main`. The CI
workflow path, immutable repository IDs, run ID and rerun attempt are checked
again against GitHub before secret access. Failed, cancelled, forked, stale or
superseded runs cannot deploy. Manual and secret-change relay dispatches remain
available, but fail immediately if the latest exact-commit CI is not already
successful. CI artifacts and caches are not imported into the trusted sync job.

Infisical remains the source of application secrets. The shared GitHub reader has Viewer access to the assigned production vaults, and the completed rollout requires its server-side OIDC policy to match the exact approved reusable workflow revision, caller repository IDs, owner ID, main branch and Production context. The trusted `apps.json` selects the source vault and destination from the immutable caller repository ID; app files and inputs cannot change that mapping. The reader itself can access all assigned vaults inside the trusted job. The Infisical reader token stays in the trusted job, which sends the allowlisted values only to their configured Production destination. The Vercel deployment credential remains in this repository's GitHub Production environment.

The pinned shared source and [trust contract](https://github.com/tsilva/.github/blob/c262be7b75fe4654c170eb5e13240808a70b9936/.github/actions/production-delivery/README.md) are authoritative. App repositories retain only the pinned caller workflow. Source/destination mappings, credential handling and boundary tests are maintained centrally; no app code executes in the privileged job.

The workflow does not run on pull requests or forks, export `.env` files, upload secret artifacts, delete secret variables, or change preview/development variables. All required source keys and destination targets are checked before writes. Failed CI or sync prevents deployment. Existing production remains live on failure.

Automatic secret-change delivery uses a standalone Cloudflare Worker with a private GitHub App, independent of application deployments. Each vault's signed General webhook is restricted to `prod`, `/`, and `secrets.modified`. The relay receives event metadata and never fetches application secrets. It verifies raw-body HMACs and timestamps, stores pending routing metadata durably, coalesces bursts and retries dispatches during GitHub outages. A per-repository installation token starts only the fixed entry workflow on `main`. The relay endpoint is `https://production-deployment-relay.tsilva-production-delivery.workers.dev/infisical`. Webhook activation and per-app live verification are required before calling the automatic path operational.

Use **Actions → Production delivery → Run workflow → main** to recover after fixing a failed workflow. A relay acknowledgement confirms durable acceptance, and a GitHub dispatch acknowledgement confirms only that the run was accepted. Neither confirms deployment success. There is no polling schedule. Deployment credentials expire after one year and need rotation before expiry.

Native Infisical syncs are disabled after this workflow has successfully replaced them. Updating a deployment credential in GitHub does not replace application keys in Infisical.

## R2 environments

Configured and verified on 2026-10-14:

| Environment | Bucket | Cloudflare account token | Infisical source |
| --- | --- | --- | --- |
| Local development / Vercel Preview | `aipit-development` | `aipit-development-20261014` | Linked `aipit` project, Development `/` |
| Production | `aipit` | `aipit-production-20261014` | `aipit-production`, Production `/` |

Both tokens permit Object Read & Write only on their named bucket and expire
on October 14, 2027. Rotate before expiry. The Development bucket has no public
development URL or custom domain. Production's existing enabled
`aipit-shares.tsilva.eu` custom domain was retained. Public replay links are served by the application; browser
clients never receive storage credentials. Production bucket names, object
prefixes and existing replay links were retained.

The local helper reads private credentials from the Development vault; local
`R2_BUCKET_NAME=aipit-development` remains non-secret configuration in the ignored
`.env`. Vercel Development and Preview use the same non-production bucket/token.
Preview has no explicit `NEXT_PUBLIC_SITE_URL`, so share links use `VERCEL_URL`.

For rotation, create an overlapping replacement restricted to the same bucket,
verify synthetic write/read/delete and denial on the other bucket, update the
corresponding Infisical source and Vercel environment, and redeploy. Verify share
creation, replay retrieval and existing Production links before revoking the old
token. Historical deployments freeze credentials: after revocation, rebuild an
older application commit with current environment values before rolling back.

Production and Preview call OpenRouter directly with their own server-only `OPENROUTER_API_KEY`. Production delivery reads this key only from this app’s isolated production Infisical project; it never copies a development key. Missing production keys fail closed. AgentBridge is used only for development. Production text requests use `deepseek/deepseek-v4.1-flash-1017` with reasoning disabled.

Production delivery classifies public settings through the pinned `configNames` list; all other allowlisted values remain write-only Secrets. Vercel’s Require Separate Values policy stays enabled: real Production secrets must differ from non-production values. Existing variables are updated by their exact Production IDs. A legacy Secret explicitly listed as public configuration is replaced only in Production because Vercel cannot convert it to Config in place; Preview and Development rows are preserved. Provider responses and credential values are never logged. A failed sync holds deployment; rerun delivery after fixing the named key at its source.

## Staging a prebuilt deployment

Use **Actions → Production delivery → Run workflow → main** with **stage_prebuilt** selected to build and verify a Vercel deployment while production domains keep serving the live release. Leave the option clear for a production delivery.

GitHub Actions seals the source maps from the exact Production build and removes them from the prebuilt deployment. The trusted shared upload job reads the central Sentry upload token from Infisical and confirms that Sentry processed the bundle before Production promotion. The build receives only public Sentry configuration.

## Documentation-only changes

CI still runs on `main`. Before automatic delivery, GitHub compares the candidate
with the previous successful automatic run. Changes confined to Markdown under
`docs/` and the root documentation files listed in the workflow skip deployment.
The check considers both names of a renamed file. Mixed changes, missing history,
divergent commits and comparisons of 300 or more files follow normal delivery.
Manual and secret-change dispatches still require successful CI and bypass this filter.

## Cloudflare delivery

The public page allowlist is `/legal`. Use a 24-hour Cloudflare
lifetime with browser revalidation only after enabling the shared cache contract.
Keep the location-dependent homepage, signed shares, live debate requests and API routes outside shared caching.

Keep local and initial builds on the origin. Only the registered publisher sets
`NEXT_R2=true` to serve immutable Next bundles from `https://assets-aipit.tsilva.eu`.
Verify the staged release and every published object before promotion. After
promotion or rollback, purge only the application hostname and check the new
release marker, cache hits, asset URLs and private request bypasses.

## Prebuilt server functions

The hosted build embeds the release ID from `VERCEL_DEPLOYMENT_ID`. Vercel
functions must start without `NEXT_DEPLOYMENT_ID` in the runtime environment.
The build checks the final server configuration and rejects an incorrect
release ID or runtime-only resolution. Verify that `/` renders the debate
studio without shared caching after promotion and rollback. The cached
`/legal` check alone cannot verify the dynamic homepage.

## Brand artwork

Keep the original brand PNGs in `image-assets/sources/` and their SHA-256 hashes in
`image-assets/provenance.json`. Verify those hashes before regenerating exports.
Keep only the browser exports and supporting metadata in `public/brand/`.
After deployment, check that Vercel Resources lists the generated icons and
social image and contains no PNGs under `/brand/sources/`.
