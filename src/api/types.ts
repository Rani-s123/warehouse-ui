export type Role = 'admin' | 'auditor' | 'technician';

export interface User {
  id: number;
  username: string;
  role: Role | null;
  is_active: boolean;
  date_joined: string;
  last_login: string | null;
}

export interface Pallet {
  id: number;
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: number;
  location: string;
  in_stock: boolean;
  loaded_at: string;
  loaded_by: string | null;
  unloaded_at: string | null;
  unloaded_by: string | null;
}

export interface Location {
  code: string;
  column: string;
  row: number;
  is_transfer: boolean;
  pallet: Pallet | null;
}

export interface Summary {
  capacity: number;
  occupied: number;
  free: number;
}

export interface WarehouseMap {
  generated_at: string;
  summary: Summary;
  shuttle: (Shuttle & { operations_available: boolean }) | null;
  locations: Location[];
}

export interface Movement {
  id: number;
  kind: 'load' | 'unload';
  location_code: string;
  pallet: number;
  pallet_number: string;
  item_name: string;
  quantity: number;
  performed_by_username: string;
  created_at: string;
}

export interface Shuttle {
  identifier: string;
  status: 'IDLE' | 'BUSY' | 'CHARGING' | 'FAULT' | 'MAINTENANCE';
  battery_percent: number;
  updated_at: string;
}

export interface HistoryPoint {
  date: string;
  occupied: number;
  free: number;
}

export interface Dashboard {
  generated_at: string;
  current: Summary & {
    utilization_percent: number;
    total_units: number;
    loads_today: number;
    unloads_today: number;
  };
  history: HistoryPoint[];
  history_definition: string;
  top_items: { item_name: string; pallets: number; units: number }[];
  oldest_pallets: Pallet[];
  recent_movements: Movement[];
}

export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
