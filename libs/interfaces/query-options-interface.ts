export interface QueryOptions {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  // filters?: {
  //   isActive?: string | boolean;
  //   tags?: string[];
  //   saasAppId?: string[];
  //   scanFrequency?: string[];
  //   riskLevel?: string;
  //   isCompatible?: boolean;
  //   role?: string;
  //   isUsed?: boolean;
  //   active?: boolean;
  //   authMethod?: string;
  //   [key: string]: any; // Allow additional filter properties
  // };
  filters?: {
    [key: string]: any; // Allow additional filter properties
  };
} 