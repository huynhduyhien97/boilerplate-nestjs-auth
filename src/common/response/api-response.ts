export interface PaginationMeta {
  totalItems: number;
  totalPages: number;
  currentPage: number;
  hasNext: boolean;
}

export interface PaginatedData<T> {
  items: T[];
  pagination: PaginationMeta;
}

export class ApiResponse<T = any> {
  statusCode: number;
  message: string;
  data: T;

  constructor(statusCode: number, message: string, data: T) {
    this.statusCode = statusCode;
    this.message = message;
    this.data = data;
  }

  static ok<T>(message: string, data: T): ApiResponse<T> {
    return new ApiResponse(200, message, data);
  }

  static created<T>(message: string, data: T): ApiResponse<T> {
    return new ApiResponse(201, message, data);
  }

  static paginated<T>(
    message: string,
    items: T[],
    pagination: PaginationMeta,
  ): ApiResponse<PaginatedData<T>> {
    return new ApiResponse(200, message, { items, pagination });
  }
}

/** Helper to build pagination meta */
export function buildPagination(
  total: number,
  page: number,
  limit: number,
): PaginationMeta {
  const totalPages = Math.ceil(total / limit);
  return {
    totalItems: total,
    totalPages,
    currentPage: page,
    hasNext: page < totalPages,
  };
}
