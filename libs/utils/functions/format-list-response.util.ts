export interface ListResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  results: number;
}

export function formatListResponse<T>(
  items: T[],
  total: number,
  page: number = 1,
  limit: number = total
): ListResponse<T> {
  return {
    items,
    total,
    page,
    limit,
    results: items.length,
  };
} 