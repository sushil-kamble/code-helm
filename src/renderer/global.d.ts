import type { CodeHelmApi } from '../shared/ipcSchemas';

declare global {
  interface Window {
    codeHelm: CodeHelmApi;
  }
}

export {};
