# @near-kit/react

## 0.21.0-rc.1

### Patch Changes

- Updated dependencies [016d8cd]
- Updated dependencies [a113d30]
  - near-kit@0.21.0-rc.1

## 0.21.0-rc.0

### Patch Changes

- Updated dependencies [86cf14a]
- Updated dependencies [204c22f]
- Updated dependencies [86cf14a]
- Updated dependencies [58386b2]
- Updated dependencies [6831f3b]
- Updated dependencies [a6d8508]
- Updated dependencies [58386b2]
  - near-kit@0.21.0-rc.0

## 0.20.2

### Patch Changes

- Updated dependencies [ae2a7eb]
- Updated dependencies [fe556b5]
  - near-kit@0.20.2

## 0.20.1

### Patch Changes

- Updated dependencies [316e8ed]
  - near-kit@0.20.1

## 0.20.0

### Patch Changes

- Updated dependencies [1bfb46e]
- Updated dependencies [1ddce4b]
- Updated dependencies [d2fed66]
  - near-kit@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [3815d21]
- Updated dependencies [8e008b9]
- Updated dependencies [7073aff]
  - near-kit@0.19.0

## 0.18.0

### Patch Changes

- Updated dependencies [8c0172d]
  - near-kit@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies [7009693]
- Updated dependencies [9bd0a81]
  - near-kit@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [e795c10]
  - near-kit@0.16.0

## 0.15.0

### Patch Changes

- Updated dependencies [36aab93]
- Updated dependencies [e9480f3]
- Updated dependencies [259a1ad]
- Updated dependencies [581b961]
- Updated dependencies [db06bac]
- Updated dependencies [c714e62]
- Updated dependencies [7a96bd8]
- Updated dependencies [0f736d5]
- Updated dependencies [adaa4a3]
- Updated dependencies [6cd17be]
- Updated dependencies [4b5ef41]
- Updated dependencies [3c5e28a]
- Updated dependencies [f8e8254]
  - near-kit@0.15.0

## 0.14.0

### Patch Changes

- Updated dependencies [7b6857b]
- Updated dependencies [23dc90a]
- Updated dependencies [bc4ca03]
  - near-kit@0.14.0

## 0.13.1

### Patch Changes

- Updated dependencies [fe383e3]
  - near-kit@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [c084f7f]
- Updated dependencies [d1dfd2d]
- Updated dependencies [ad3bba1]
- Updated dependencies [e25c855]
- Updated dependencies [8311ffc]
  - near-kit@0.13.0

## 0.12.0

### Patch Changes

- Updated dependencies [5987f39]
- Updated dependencies [1f33644]
- Updated dependencies [d6c541e]
- Updated dependencies [5987f39]
- Updated dependencies [e75be6e]
  - near-kit@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [9005294]
  - near-kit@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [7039bbf]
  - near-kit@0.10.0

## 0.9.0

### Minor Changes

- a42b460: Release v0.9.0

  - Move near-kit from peerDependencies to dependencies in @near-kit/react
  - This enables proper lockstep versioning with changesets

### Patch Changes

- Updated dependencies [a58fd6c]
- Updated dependencies [a42b460]
  - near-kit@0.9.0

## 0.8.3

### Patch Changes

- 8729188: Initial release of @near-kit/react - React bindings for near-kit.

  **Hooks included:**

  - `NearProvider` / `useNear()` - Context management
  - `useView()` - Contract view calls with loading/error state
  - `useCall()` - Contract change calls with mutation state
  - `useSend()` - NEAR token transfers
  - `useBalance()` - Account balance fetching
  - `useAccountExists()` - Account existence checks
  - `useAccount()` - Current connected account state
  - `useContract()` - Typed contract instances

  **Philosophy:**

  - Thin wrappers around near-kit, not a separate abstraction
  - Simple loading/error/data state management
  - No caching - use React Query or SWR for advanced features
  - Full TypeScript support

  **Documentation:**

  - README includes React Query and SWR integration examples
  - SSR/Next.js guidance included

- Updated dependencies [ef3d67f]
- Updated dependencies [78b65fd]
- Updated dependencies [c387dad]
  - near-kit@0.8.3
