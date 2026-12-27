## Summary
Describe the changes introduced by this pull request and link any related issues.

## Type of Change
- [ ] Bug fix
- [ ] New feature or scanner rule
- [ ] Documentation update
- [ ] Refactoring / Maintenance

## Verification Checklist
- [ ] Backend linting passes (`ruff check app cli alembic ../tests/backend`)
- [ ] Backend unit & API tests pass (`pytest -v`)
- [ ] Frontend typecheck & tests pass (`npm run lint && npm test`)
- [ ] Frontend production build succeeds (`npm run build`)
- [ ] No secrets, tokens, or `.env` files are included
- [ ] New scanner rules are deterministic, evidence-based, and covered by mocked tests
