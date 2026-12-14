---
name: release
description: Check local artifacts for the shared packages used by My-agent.
---

# Checking shared package releases

Run repository commands from the repo root (two directories above this skill), unless instructed otherwise.

**Lockstep versioning**: all public packages share one version; every release updates all together. `patch` = fixes + additions, `minor` = breaking changes. No major releases.

1. **Update CHANGELOGs**: ask the user whether they ran the `/cl` prompt on the latest commit on `main`. If not, they must run `/cl` first to audit and update each package's `[Unreleased]` section before releasing.

2. Run `npm run check` and `npm run check --workspace p2`. Verify the affected p2 features with focused tests.
3. Use `npm run release:local` for local package verification. It packs the shared workspaces and smoke-tests each package in an isolated npm consumer. Check the reported manifest and tarballs.
4. The upstream CLI binary and announcement workflow has been retired. A tag alone does not verify publication. Require explicit authorization before versioning, tagging, pushing, or publishing. Check the intended repository, registry and package ownership before proceeding.
