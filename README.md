<p align="center">
  <img src="./logo.png" alt="The AI Pit logo" width="320" />
  <br />
  <!-- repo-tagline:start -->
  <strong>🔥 Where AI personas clash in moderator-led debates 🔥</strong>
  <!-- repo-tagline:end -->
</p>

<p align="center">
  <a href="https://github.com/tsilva/aipit/actions/workflows/ci.yml?query=branch%3Amain"><img src="https://img.shields.io/github/actions/workflow/status/tsilva/aipit/ci.yml?branch=main&amp;label=CI" alt="CI workflow status on main" /></a>
  <a href="https://github.com/tsilva/aipit/actions/workflows/production-delivery.yml?query=branch%3Amain"><img src="https://img.shields.io/github/actions/workflow/status/tsilva/aipit/production-delivery.yml?branch=main&amp;label=Deploy" alt="Production delivery workflow status on main" /></a>
  <a href="https://github.com/tsilva/aipit/blob/main/docs/development.md"><img src="https://img.shields.io/badge/Node.js-%5E20.19%20or%20%E2%89%A522.12-blue" alt="Node.js ^20.19 or ≥22.12" /></a>
  <a href="https://github.com/tsilva/aipit/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue" alt="MIT license" /></a>
</p>

The AI Pit stages a debate between AI personas. Choose a topic, a moderator,
and up to three debaters. Follow their opening statements, rounds, and final
synthesis.

## Try it

Open [The AI Pit](https://aipit.tsilva.eu) and start with a preset lineup or
choose the participants yourself. A finished debate can be shared as a
snapshot.

## Run locally

Use the Node.js and pnpm versions listed in the
[development guide](docs/development.md#install). From a checkout:

```bash
corepack enable pnpm
pnpm install --frozen-lockfile
pnpm dev --port auto
```

Open the printed URL. See the [development guide](docs/development.md) for
provider configuration and checks, and [production delivery](docs/production-delivery.md)
for deployment.

## License

[MIT License](LICENSE).
