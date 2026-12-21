# Contributing to PulseCheck

Thank you for helping improve PulseCheck! Everything from typo fixes to new features is welcome.

## Local Setup

1. Fork the repository and clone your fork.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy the environment template:
   ```bash
   copy .env.example .env   # Windows
   cp .env.example .env     # macOS / Linux
   ```
4. Seed demo data and start the dev servers:
   ```bash
   npm run seed
   npm run dev
   ```

## Branch Naming

Create a short, descriptive branch from `main`:

- `feat/slack-alerts`
- `fix/redirect-header-parsing`
- `docs/update-deploy-guide`
- `test/status-page-buckets`

## Commit Style

We use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` a new feature (e.g. `feat(server): add webhook alerts`)
- `fix:` a bug fix (e.g. `fix(client): preserve range tab on refresh`)
- `docs:` documentation only
- `test:` adding or updating tests
- `chore:` tooling, dependencies, or cleanup
- `ci:` GitHub Actions workflow changes

## Running Checks

Before opening a pull request, make sure all checks pass:

```bash
npm run lint
npm test
npm run build
npm run format:check
```

## Pull Request Checklist

- [ ] Changes stay focused and minimal
- [ ] All inputs are validated with Zod (server) and show friendly errors (client)
- [ ] New behavior is covered by unit tests where applicable
- [ ] `npm run lint`, `npm test`, and `npm run build` pass locally
- [ ] Documentation is updated if routes, env vars, or behavior changed
- [ ] No `.env` files, API keys, or local `.db` files are committed
