import { SelectQueryBuilder, ObjectLiteral } from 'typeorm';

export interface PaginationOptions {
  page?: number;
  limit?: number;
  search?: string;
  searchableFields?: string[];
  sortBy?: string; // e.g. "name:ASC,email:DESC"
}

export function applyPaginationSearchAndSort<T extends ObjectLiteral>(
  query: SelectQueryBuilder<T>,
  queryOptions: PaginationOptions
): SelectQueryBuilder<T> {
  // Input validation and defaults - parse string numbers
  const pageNumber = typeof queryOptions.page === 'string' ? parseInt(queryOptions.page, 10) : queryOptions.page;
  const limitNumber = typeof queryOptions.limit === 'string' ? parseInt(queryOptions.limit, 10) : queryOptions.limit;
  
  const page = Number.isInteger(pageNumber) && pageNumber! > 0 ? pageNumber! : 1;
  const limit = Number.isInteger(limitNumber) && limitNumber! > 0 ? limitNumber! : 10;
  const search = queryOptions.search?.trim();
  const searchableFields = Array.isArray(queryOptions.searchableFields) ? queryOptions.searchableFields : [];
  const sortBy = queryOptions.sortBy;


  // Apply search
  if (search && searchableFields.length) {
    const searchConditions = searchableFields.map((field, idx) =>
      `${query.alias}.${field} ILIKE :search${idx}`
    );
    searchConditions.forEach((condition, idx) => {
      if (idx === 0) {
        query.where(condition, { [`search${idx}`]: `%${search}%` });
      } else {
        query.orWhere(condition, { [`search${idx}`]: `%${search}%` });
      }
    });
  }


  // Apply sorting
  if (sortBy) {
    const sortFields = sortBy.split(',').map(s => s.trim()).filter(Boolean);
    sortFields.forEach(sortField => {
      const [field, order] = sortField.split(':').map(s => s.trim());
      if (field) {
        query.addOrderBy(
          `${query.alias}.${field}`,
          order && order.toUpperCase() === 'DESC' ? 'DESC' : 'ASC'
        );
      }
    });
  } else {
    // Default sort by createdAt DESC if exists
    if ((query.expressionMap.mainAlias?.metadata.columns || []).some(col => col.propertyName === 'createdAt')) {
      query.addOrderBy(`${query.alias}.createdAt`, 'DESC');
    }
  }

  // Apply pagination
  query.skip((page - 1) * limit).take(limit);

  return query;
} 