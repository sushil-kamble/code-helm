interface BridgeError extends Error {
  code?: string;
  details?: unknown;
}

export const getBridgeErrorCode = (error: unknown): string | undefined => {
  if (error && typeof error === 'object' && 'code' in error) {
    return (error as BridgeError).code;
  }
  return undefined;
};

export const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }
  return 'Unexpected error';
};
