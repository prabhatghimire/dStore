import { KhataStatement } from '../types';
import { api, buildQuery } from './client';

export interface KhataQuery {
  take?: number;
  skip?: number;
}

/**
 * Khata statement: balance, credit limit, pending credit (open CREDIT orders not yet
 * dispatched), available credit and ledger entries newest-first.
 */
export function getKhata(query: KhataQuery = {}): Promise<KhataStatement> {
  const qs = buildQuery({ take: query.take, skip: query.skip });
  return api.get<KhataStatement>(`/me/khata${qs}`);
}
