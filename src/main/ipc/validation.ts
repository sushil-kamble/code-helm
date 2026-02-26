import { z, ZodError } from 'zod';
import { structuredErrorSchema, type StructuredError } from '../../shared/ipcSchemas';

export class IpcError extends Error {
  public readonly code: string;
  public readonly details?: unknown;

  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

export const toStructuredError = (error: unknown): StructuredError => {
  if (error instanceof IpcError) {
    return { code: error.code, message: error.message, details: error.details };
  }

  if (error instanceof ZodError) {
    return { code: 'VALIDATION_ERROR', message: 'Invalid IPC payload', details: error.flatten() };
  }

  if (error instanceof Error) {
    try {
      return structuredErrorSchema.parse(JSON.parse(error.message));
    } catch {
      return { code: 'INTERNAL_ERROR', message: error.message };
    }
  }

  return { code: 'INTERNAL_ERROR', message: 'Unknown error', details: error };
};

export const withValidation = <TInput, TOutput>(
  inputSchema: z.ZodType<TInput>,
  outputSchema: z.ZodType<TOutput>,
  handler: (input: TInput, event?: Electron.IpcMainInvokeEvent) => Promise<TOutput>,
) => {
  return async (event: Electron.IpcMainInvokeEvent, rawInput: unknown): Promise<TOutput> => {
    try {
      const input = inputSchema.parse(rawInput);
      const result = await handler(input, event);
      return outputSchema.parse(result);
    } catch (error) {
      const structuredError = toStructuredError(error);
      console.error('[code-helm][ipc]', structuredError);
      throw new Error(JSON.stringify(structuredError));
    }
  };
};
