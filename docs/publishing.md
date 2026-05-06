# Publishing

This repository publishes the framework and scaffold CLI as one npm package:

```txt
@gotch/nextsignal
```

The package includes:

- `dist`
- `bin`
- `templates`
- `README.md`
- `LICENSE`
- `package.json`

The long-form docs under `docs/` are intentionally not included in the npm tarball.

## Before Publishing

Run:

```bash
pnpm check
pnpm test
pnpm build
pnpm smoke:scaffold
pnpm smoke:release
```

## Alpha Versioning

Use alpha versions while APIs are still settling:

```txt
0.1.0-alpha.1
0.1.0-alpha.2
0.1.0-alpha.3
```

Npm does not allow publishing the same version twice.

## Publish

```bash
pnpm publish --access public --tag alpha
```

If npm asks for 2FA:

```bash
pnpm publish --access public --tag alpha --otp=YOUR_CODE
```

## Verify

```bash
npm view @gotch/nextsignal
npm view @gotch/nextsignal dist-tags
```

Scaffold test:

```bash
npm exec --package=@gotch/nextsignal@alpha -- nextsignal create my-app
cd my-app
npm install
npm run dev
```

## GitHub

Push the standalone package repo after commits:

```bash
git push origin main
```

Keep docs changes reviewed in git with the code changes they explain.
