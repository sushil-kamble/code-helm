import type { ScratchpadApi } from '../../shared/ipcSchemas';

declare global {
  interface Window {
    scratchpad: ScratchpadApi;
  }
}

export {};
