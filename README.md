# AutoX TypeScript Template

Provides a lightweight starter that bundles the AutoX runtime type declarations.

## Layout
- `types/native-types` and `types/v7-api/native-types` replicate the `.d.ts` files from the AutoX project.
- `types/v7-api/autox-native.d.ts` and `types/v6-api/types/globals.d.ts` expose the global APIs you can call from TypeScript.
- `src/index.ts` is a minimal entry that uses `toast` so the compiler picks up a real API.
- `tsconfig.json` points `typeRoots` at the copied declarations.
- `package.json` lets you `npm run build`.

## Getting started
1. `cd ~/Projects/autox-typescript-template`
1. `npm install`
1. `npm run build`
1. Edit `src/index.ts` or add other files under `src/`; the AutoX definitions are available globally.

## Refreshing definitions
Copy any updated `.d.ts` files from `AutoX/autojs/src/main/js/...` to the matching `types/` subdirectory here to keep the template in sync.
