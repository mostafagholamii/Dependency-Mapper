# Contributing to Dependency Mapper

Thank you for contributing to Dependency Mapper.

## Guidelines

1. **Read-only by default**: Never add endpoints or helpers that modify running processes, systemd units, or host networking.
2. **Never fabricate evidence**: Every graph relationship must accurately report `OBSERVED`, `INFERRED`, or `UNKNOWN`.
3. **No shell execution**: Avoid `shell: true` and string-interpolated commands.
4. **Protect secrets**: Run all command-line values through `redactCommandLine` before returning or persisting them.
5. **Test your changes**: Add deterministic unit tests under `server/tests/` or `src/utils/` and verify with:

```bash
npm run test
npm run lint
npm run build
```

## Pull Request Checklist

- Clear description of the problem and engineering trade-offs
- Unit tests covering new parsing, graph inference, or diff behavior
- Documentation updated if API contracts or permissions change
