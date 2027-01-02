export function isPaidRegistrationFee(value: string | undefined): boolean {
  const fee = value?.trim() ?? "";
  return fee !== "" && !/^free$/i.test(fee) && !/^(?:BDT\s*)?0+(?:\.0+)?$/i.test(fee);
}

export function normalizeBkashTransactionId(value: string): string | null {
  const id = value.trim().toUpperCase();
  return /^[A-Z0-9]{6,32}$/.test(id) ? id : null;
}
